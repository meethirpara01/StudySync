const assert = require('node:assert/strict');
const { afterEach, beforeEach, test } = require('node:test');
const studyGroupService = require('../src/services/studyGroup.service');
const whiteboardRepository = require('../src/repositories/whiteboard.repository');
const whiteboardService = require('../src/services/whiteboard.service');
const whiteboardImageService = require('../src/services/whiteboardImage.service');
const Whiteboard = require('../src/models/whiteboard.model');
const WhiteboardElement = require('../src/models/whiteboardElement.model');

const groupId = '64b000000000000000000001';
const userId = '64b000000000000000000002';

const originalRequireMember = studyGroupService.requireMember;
const originalFindByGroupId = whiteboardRepository.findByGroupId;
const originalCreateForGroup = whiteboardRepository.createForGroup;

let authorizedGroups;
let createdBoards;

beforeEach(() => {
  authorizedGroups = [];
  createdBoards = [];
  studyGroupService.requireMember = async (authorizedGroupId, authorizedUserId) => {
    authorizedGroups.push({ groupId: authorizedGroupId, userId: authorizedUserId });
  };
  whiteboardRepository.findByGroupId = async () => null;
  whiteboardRepository.createForGroup = async (boardGroupId, boardUserId) => {
    createdBoards.push({ groupId: boardGroupId, userId: boardUserId });
    return { groupId: boardGroupId, createdBy: boardUserId };
  };
});

afterEach(() => {
  studyGroupService.requireMember = originalRequireMember;
  whiteboardRepository.findByGroupId = originalFindByGroupId;
  whiteboardRepository.createForGroup = originalCreateForGroup;
});

test('creates a group whiteboard only after membership authorization', async () => {
  const board = await whiteboardService.getOrCreateForGroup(groupId, userId);

  assert.deepEqual(authorizedGroups, [{ groupId, userId }]);
  assert.deepEqual(createdBoards, [{ groupId, userId }]);
  assert.equal(board.groupId, groupId);
});

test('does not access the board repository when membership authorization fails', async () => {
  let findCalls = 0;
  studyGroupService.requireMember = async () => {
    throw new Error('You do not have access to this study group');
  };
  whiteboardRepository.findByGroupId = async () => {
    findCalls += 1;
    return { groupId };
  };

  await assert.rejects(
    whiteboardService.getForGroup(groupId, userId),
    /do not have access/
  );
  assert.equal(findCalls, 0);
  assert.deepEqual(createdBoards, []);
});

test('rejects invalid group IDs before checking membership', async () => {
  await assert.rejects(
    whiteboardService.getOrCreateForGroup('not-an-object-id', userId),
    (error) => error.statusCode === 400
  );
  assert.deepEqual(authorizedGroups, []);
});

test('returns not found when a member requests a board that has not been created', async () => {
  await assert.rejects(
    whiteboardService.getForGroup(groupId, userId),
    (error) => error.statusCode === 404
  );
  assert.deepEqual(authorizedGroups, [{ groupId, userId }]);
});

test('updates and trims the title through the repository', async () => {
  const originalUpdateTitle = whiteboardRepository.updateTitle;
  let updatedTitle;
  whiteboardRepository.updateTitle = async (boardGroupId, title) => {
    updatedTitle = { groupId: boardGroupId, title };
    return updatedTitle;
  };

  try {
    const board = await whiteboardService.updateTitle(groupId, userId, '  Biology review  ');
    assert.equal(board, updatedTitle);
    assert.deepEqual(updatedTitle, { groupId, title: 'Biology review' });
  } finally {
    whiteboardRepository.updateTitle = originalUpdateTitle;
  }
});

test('undo after redo checks the latest operation version', async () => {
  const originals = {
    createForGroup: whiteboardRepository.createForGroup,
    findOperation: whiteboardRepository.findOperation,
    findElement: whiteboardRepository.findElement,
    updateOperation: whiteboardRepository.updateOperation,
    getStateMetadata: whiteboardService.getStateMetadata,
    applyOperation: whiteboardService.applyOperation,
  };
  const originalOperation = {
    operationId: 'original-operation',
    elementId: 'element-1',
    operationType: 'create',
    elementType: 'rectangle',
    userId,
    redoneBy: 'redo-operation',
    after: { properties: { x: 5, y: 8, width: 100, height: 50 } },
  };
  const redoOperation = { operationId: 'redo-operation', resultElementVersion: 3 };
  let appliedOperation;

  whiteboardRepository.findOperation = async (_boardId, operationId) => (
    operationId === originalOperation.operationId ? originalOperation : redoOperation
  );
  whiteboardRepository.findElement = async () => ({
    elementId: 'element-1',
    type: 'rectangle',
    properties: originalOperation.after.properties,
    version: 3,
    isDeleted: false,
  });
  whiteboardRepository.updateOperation = async () => ({ ...originalOperation });
  whiteboardService.getStateMetadata = async () => ({ whiteboard: { _id: 'board-1' } });
  whiteboardService.applyOperation = async (_groupId, _userId, operation) => {
    appliedOperation = operation;
    return {
      operation: { operationId: 'next-undo', resultElementVersion: 4 },
      element: { elementId: 'element-1', version: 4 },
      boardVersion: 4,
    };
  };

  try {
    await whiteboardService.undo(groupId, userId, originalOperation.operationId);
    assert.equal(appliedOperation.baseVersion, 3);
    assert.equal(appliedOperation.operationType, 'delete');
  } finally {
    whiteboardRepository.createForGroup = originals.createForGroup;
    whiteboardRepository.findOperation = originals.findOperation;
    whiteboardRepository.findElement = originals.findElement;
    whiteboardRepository.updateOperation = originals.updateOperation;
    whiteboardService.getStateMetadata = originals.getStateMetadata;
    whiteboardService.applyOperation = originals.applyOperation;
  }
});

test('applies versioned operations idempotently and rejects stale updates', async () => {
  const methods = [
    'createForGroup',
    'findOperation',
    'findElement',
    'createElement',
    'updateElement',
    'incrementBoardVersion',
    'createOperation',
  ];
  const originals = Object.fromEntries(
    methods.map((method) => [method, whiteboardRepository[method]])
  );
  const elements = new Map();
  const operations = new Map();
  let boardVersion = 0;
  whiteboardRepository.createForGroup = async () => ({ _id: 'board-1' });
  whiteboardRepository.findOperation = async (_boardId, operationId) => operations.get(operationId) || null;
  whiteboardRepository.findElement = async (_boardId, elementId) => elements.get(elementId) || null;
  whiteboardRepository.createElement = async (data) => {
    const element = { ...data, version: 1, isDeleted: false };
    elements.set(element.elementId, element);
    return element;
  };
  whiteboardRepository.updateElement = async (_boardId, elementId, baseVersion, updates) => {
    const element = elements.get(elementId);
    if (!element || element.version !== baseVersion) return null;
    const updated = { ...element, ...updates, version: element.version + 1 };
    elements.set(elementId, updated);
    return updated;
  };
  whiteboardRepository.incrementBoardVersion = async () => ({ version: ++boardVersion });
  whiteboardRepository.createOperation = async (operation) => {
    operations.set(operation.operationId, operation);
    return operation;
  };

  const create = {
    operationId: 'create-1',
    elementId: 'element-1',
    operationType: 'create',
    elementType: 'rectangle',
    properties: { x: 10, y: 12, width: 100, height: 60 },
  };
  try {
    const created = await whiteboardService.applyOperation(groupId, userId, create);
    assert.equal(created.element.version, 1);
    assert.equal(created.boardVersion, 1);

    const duplicate = await whiteboardService.applyOperation(groupId, userId, create);
    assert.equal(duplicate.duplicate, true);
    assert.equal(boardVersion, 1);

    const update = await whiteboardService.applyOperation(groupId, userId, {
      ...create,
      operationId: 'update-1',
      operationType: 'update',
      baseVersion: 1,
      properties: { ...create.properties, width: 160 },
    });
    assert.equal(update.element.version, 2);
    assert.equal(update.element.properties.width, 160);

    await assert.rejects(
      whiteboardService.applyOperation(groupId, userId, {
        ...create,
        operationId: 'stale-update',
        operationType: 'update',
        baseVersion: 1,
        properties: { ...create.properties, width: 200 },
      }),
      (error) => error.statusCode === 409
    );
    assert.equal(boardVersion, 2);
  } finally {
    methods.forEach((method) => {
      whiteboardRepository[method] = originals[method];
    });
  }
});

test('detects supported image types from file signatures', () => {
  assert.equal(whiteboardImageService.detectImageType(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  ), 'image/png');
  assert.equal(whiteboardImageService.detectImageType(
    Buffer.from([0xff, 0xd8, 0xff, 0x00])
  ), 'image/jpeg');
  assert.equal(whiteboardImageService.detectImageType(Buffer.from('not an image')), null);
});

test('stores one board per group and uses a separate element collection', () => {
  const groupIndex = Whiteboard.schema.indexes().find(
    ([fields, options]) => fields.groupId === 1 && options.unique
  );
  const elementIndex = WhiteboardElement.schema.indexes().find(
    ([fields, options]) => fields.whiteboardId === 1 && fields.elementId === 1 && options.unique
  );

  assert.ok(groupIndex);
  assert.ok(elementIndex);
  assert.equal(Whiteboard.schema.path('title').defaultValue, 'Study Board');
});
