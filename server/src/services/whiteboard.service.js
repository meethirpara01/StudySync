const crypto = require('node:crypto');
const mongoose = require('mongoose');
const studyGroupService = require('./studyGroup.service');
const whiteboardRepository = require('../repositories/whiteboard.repository');

const elementTypes = new Set([
  'freehand',
  'highlighter',
  'line',
  'rectangle',
  'ellipse',
  'arrow',
  'connector',
  'text',
  'sticky-note',
  'image',
]);
const clientOperationTypes = new Set(['create', 'update', 'delete']);
const internalOperationTypes = new Set([...clientOperationTypes, 'restore']);
const maxPropertiesBytes = 128 * 1024;
const maxCoordinate = 100000;
const maxImagePath = /^\/api\/whiteboards\/[a-f\d]{24}\/images\/[a-f\d]{24}$/i;

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const serializeElement = (element) => ({
  elementId: element.elementId,
  type: element.type,
  properties: element.properties,
  version: element.version,
  isDeleted: element.isDeleted,
  createdBy: element.createdBy,
  updatedBy: element.updatedBy,
});

const validateProperties = (type, properties, groupId) => {
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) {
    throw createError('Element properties must be an object', 400);
  }

  if (Buffer.byteLength(JSON.stringify(properties), 'utf8') > maxPropertiesBytes) {
    throw createError('Element properties exceed the allowed size', 413);
  }

  const coordinateKeys = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'rotation'];
  for (const key of coordinateKeys) {
    if (properties[key] !== undefined &&
      (!Number.isFinite(properties[key]) || Math.abs(properties[key]) > maxCoordinate)) {
      throw createError(`Invalid ${key} value`, 400);
    }
  }

  if (properties.strokeWidth !== undefined &&
    (!Number.isFinite(properties.strokeWidth) || properties.strokeWidth < 1 || properties.strokeWidth > 100)) {
    throw createError('Stroke width must be between 1 and 100', 400);
  }

  if (properties.opacity !== undefined &&
    (!Number.isFinite(properties.opacity) || properties.opacity < 0 || properties.opacity > 1)) {
    throw createError('Opacity must be between 0 and 1', 400);
  }

  if (properties.points !== undefined) {
    if (!Array.isArray(properties.points) || properties.points.length > 10000 ||
      properties.points.some((point) =>
        !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        Math.abs(point.x) > maxCoordinate || Math.abs(point.y) > maxCoordinate
      )) {
      throw createError('Invalid drawing points', 400);
    }
  }

  if (type === 'text' || type === 'sticky-note') {
    if (typeof properties.text !== 'string' || properties.text.length > 5000) {
      throw createError('Text must be a string of 5000 characters or fewer', 400);
    }
  }

  if (type === 'image' &&
    (typeof properties.src !== 'string' ||
      !maxImagePath.test(properties.src) ||
      properties.src.split('/')[3] !== groupId ||
      !mongoose.isObjectIdOrHexString(properties.fileId))) {
    throw createError('Image elements must reference an authorized whiteboard image', 400);
  }

  return structuredClone(properties);
};

const getBoardId = (board) => board._id;

class WhiteboardService {
  validateGroupId(groupId) {
    if (!mongoose.isObjectIdOrHexString(groupId)) {
      throw createError('Invalid study group ID', 400);
    }
  }

  async authorizeGroup(groupId, userId) {
    this.validateGroupId(groupId);
    return await studyGroupService.requireMember(groupId, userId);
  }

  async getOrCreateForGroup(groupId, userId) {
    await this.authorizeGroup(groupId, userId);
    return await whiteboardRepository.createForGroup(groupId, userId);
  }

  async getForGroup(groupId, userId) {
    await this.authorizeGroup(groupId, userId);
    const whiteboard = await whiteboardRepository.findByGroupId(groupId);
    if (!whiteboard) {
      throw createError('Whiteboard not found', 404);
    }
    return whiteboard;
  }

  async updateTitle(groupId, userId, title) {
    await this.authorizeGroup(groupId, userId);
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
      throw createError('Whiteboard title must be between 1 and 120 characters', 400);
    }

    const updated = await whiteboardRepository.updateTitle(groupId, title.trim());
    if (!updated) throw createError('Whiteboard not found', 404);
    return updated;
  }

  async getState(groupId, userId) {
    await this.authorizeGroup(groupId, userId);
    const whiteboard = await whiteboardRepository.createForGroup(groupId, userId);
    const boardId = getBoardId(whiteboard);
    const [elements, operations] = await Promise.all([
      whiteboardRepository.findElements(boardId),
      whiteboardRepository.findUserOperations(boardId, userId),
    ]);

    return { whiteboard, elements, operations };
  }

  async applyOperation(groupId, userId, input, options = {}) {
    await this.authorizeGroup(groupId, userId);

    const {
      operationId,
      elementId,
      operationType,
      elementType,
      properties,
      baseVersion,
    } = input || {};
    const allowedTypes = options.internal ? internalOperationTypes : clientOperationTypes;

    if (typeof operationId !== 'string' || operationId.length < 1 || operationId.length > 80) {
      throw createError('A valid operation ID is required', 400);
    }
    if (typeof elementId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(elementId)) {
      throw createError('A valid element ID is required', 400);
    }
    if (!allowedTypes.has(operationType)) {
      throw createError('Invalid whiteboard operation type', 400);
    }
    if (!elementTypes.has(elementType)) {
      throw createError('Invalid whiteboard element type', 400);
    }

    const whiteboard = await whiteboardRepository.createForGroup(groupId, userId);
    const boardId = getBoardId(whiteboard);
    const duplicate = await whiteboardRepository.findOperation(boardId, operationId);
    if (duplicate) {
      const existingElement = await whiteboardRepository.findElement(boardId, elementId);
      return {
        duplicate: true,
        operation: duplicate,
        element: existingElement ? serializeElement(existingElement) : null,
        boardVersion: duplicate.boardVersion,
      };
    }

    const existingElement = await whiteboardRepository.findElement(boardId, elementId);
    if (operationType === 'create' && existingElement) {
      throw createError('That element already exists; sync the board and retry', 409);
    }
    if (operationType !== 'create' && !existingElement) {
      throw createError('Whiteboard element not found', 404);
    }
    if (operationType !== 'create' && existingElement.version !== baseVersion) {
      throw createError('This element changed elsewhere. The latest board state has been synced.', 409);
    }
    if (existingElement && existingElement.type !== elementType) {
      throw createError('An element cannot change its type', 400);
    }
    if ((operationType === 'delete' || operationType === 'restore') &&
      existingElement.isDeleted !== (operationType === 'restore')) {
      throw createError('Element state changed elsewhere. Sync the board and retry.', 409);
    }

    const safeProperties = operationType === 'delete'
      ? existingElement.properties
      : validateProperties(elementType, properties, groupId);

    const before = existingElement
      ? {
          type: existingElement.type,
          properties: existingElement.properties,
          isDeleted: existingElement.isDeleted,
          version: existingElement.version,
        }
      : null;

    let updatedElement;
    if (operationType === 'create') {
      try {
        updatedElement = await whiteboardRepository.createElement({
          whiteboardId: boardId,
          elementId,
          type: elementType,
          properties: safeProperties,
          createdBy: userId,
          updatedBy: userId,
          lastOperationId: operationId,
        });
      } catch (error) {
        if (error.code === 11000) {
          throw createError('That element already exists; sync the board and retry', 409);
        }
        throw error;
      }
    } else {
      const set = {
        properties: safeProperties,
        updatedBy: userId,
        isDeleted: operationType === 'delete',
        lastOperationId: operationId,
      };
      updatedElement = await whiteboardRepository.updateElement(
        boardId,
        elementId,
        baseVersion,
        set
      );
      if (!updatedElement) {
        throw createError('This element changed elsewhere. The latest board state has been synced.', 409);
      }
    }

    const updatedBoard = await whiteboardRepository.incrementBoardVersion(boardId);
    const operation = {
      whiteboardId: boardId,
      operationId,
      elementId,
      operationType,
      elementType,
      userId,
      before,
      after: {
        type: updatedElement.type,
        properties: updatedElement.properties,
        isDeleted: updatedElement.isDeleted,
        version: updatedElement.version,
      },
      baseElementVersion: baseVersion || 0,
      resultElementVersion: updatedElement.version,
      boardVersion: updatedBoard.version,
      undoOf: options.undoOf || null,
      redoOf: options.redoOf || null,
    };

    try {
      await whiteboardRepository.createOperation(operation);
    } catch (error) {
      if (error.code !== 11000) throw error;
      const priorOperation = await whiteboardRepository.findOperation(boardId, operationId);
      if (!priorOperation) throw error;
      return {
        duplicate: true,
        operation: priorOperation,
        element: serializeElement(updatedElement),
        boardVersion: priorOperation.boardVersion,
      };
    }

    return {
      duplicate: false,
      operation,
      element: serializeElement(updatedElement),
      boardVersion: updatedBoard.version,
    };
  }

  async undo(groupId, userId, operationId) {
    const { whiteboard } = await this.getStateMetadata(groupId, userId);
    const boardId = getBoardId(whiteboard);
    const original = await whiteboardRepository.findOperation(boardId, operationId);
    if (!original) throw createError('Operation not found', 404);
    if (original.undoOf || original.redoOf) {
      throw createError('Only original edits can be undone', 409);
    }
    if (original.userId.toString() !== userId.toString()) {
      throw createError('You can only undo your own operations', 403);
    }
    if (original.undoneBy && !original.redoneBy) {
      throw createError('That operation is already undone', 409);
    }

    const latestOperation = original.redoneBy
      ? await whiteboardRepository.findOperation(boardId, original.redoneBy)
      : original;
    const currentElement = await whiteboardRepository.findElement(boardId, original.elementId);
    if (!latestOperation || !currentElement ||
      currentElement.version !== latestOperation.resultElementVersion) {
      throw createError('This element has changed since your operation. It cannot be safely undone.', 409);
    }

    const inverseType = {
      create: 'delete',
      update: 'update',
      delete: 'restore',
      restore: 'delete',
    }[original.operationType];
    const inverse = await this.applyOperation(groupId, userId, {
      operationId: crypto.randomUUID(),
      elementId: original.elementId,
      operationType: inverseType,
      elementType: original.elementType,
      properties: original.before?.properties || currentElement.properties,
      baseVersion: currentElement.version,
    }, { internal: true, undoOf: original.operationId });

    await whiteboardRepository.updateOperation(
      boardId,
      original.operationId,
      { undoneBy: inverse.operation.operationId, redoneBy: null },
      { userId }
    );
    return { ...inverse, originalOperationId: original.operationId };
  }

  async redo(groupId, userId, operationId) {
    const { whiteboard } = await this.getStateMetadata(groupId, userId);
    const boardId = getBoardId(whiteboard);
    const original = await whiteboardRepository.findOperation(boardId, operationId);
    if (!original) throw createError('Operation not found', 404);
    if (original.undoOf || original.redoOf) {
      throw createError('Only original edits can be redone', 409);
    }
    if (original.userId.toString() !== userId.toString()) {
      throw createError('You can only redo your own operations', 403);
    }
    if (!original.undoneBy || original.redoneBy) {
      throw createError('That operation cannot be redone', 409);
    }

    const undoOperation = await whiteboardRepository.findOperation(boardId, original.undoneBy);
    const currentElement = await whiteboardRepository.findElement(boardId, original.elementId);
    if (!undoOperation || !currentElement ||
      currentElement.version !== undoOperation.resultElementVersion) {
      throw createError('This element has changed since undo. It cannot be safely redone.', 409);
    }

    const redoType = {
      create: 'restore',
      update: 'update',
      delete: 'delete',
      restore: 'restore',
    }[original.operationType];
    const redo = await this.applyOperation(groupId, userId, {
      operationId: crypto.randomUUID(),
      elementId: original.elementId,
      operationType: redoType,
      elementType: original.elementType,
      properties: original.after.properties,
      baseVersion: currentElement.version,
    }, { internal: true, redoOf: original.operationId });

    await whiteboardRepository.updateOperation(
      boardId,
      original.operationId,
      { redoneBy: redo.operation.operationId },
      { userId, undoneBy: original.undoneBy }
    );
    return { ...redo, originalOperationId: original.operationId };
  }

  async getStateMetadata(groupId, userId) {
    await this.authorizeGroup(groupId, userId);
    const whiteboard = await whiteboardRepository.createForGroup(groupId, userId);
    return { whiteboard };
  }
}

module.exports = new WhiteboardService();
