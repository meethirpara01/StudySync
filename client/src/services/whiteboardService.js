import axios from 'axios';

const API_URL = '/api/whiteboards';

const createOrGetWhiteboard = async (groupId) => {
  const response = await axios.post(`${API_URL}/${groupId}`);
  return response.data;
};

const updateWhiteboardTitle = async (groupId, title) => {
  const response = await axios.patch(`${API_URL}/${groupId}`, { title });
  return response.data;
};

const uploadWhiteboardImage = async (groupId, file) => {
  const formData = new FormData();
  formData.append('image', file);
  const response = await axios.post(`${API_URL}/${groupId}/images`, formData);
  return response.data;
};

const pendingStorageKey = (groupId) => `whiteboardPendingOperations:${groupId}`;

const getPendingOperations = (groupId) => {
  try {
    const stored = localStorage.getItem(pendingStorageKey(groupId));
    const operations = stored ? JSON.parse(stored) : [];
    return Array.isArray(operations) ? operations : [];
  } catch (error) {
    console.error('Unable to restore pending whiteboard edits:', error);
    return [];
  }
};

const savePendingOperations = (groupId, operations) => {
  try {
    localStorage.setItem(pendingStorageKey(groupId), JSON.stringify(operations));
  } catch (error) {
    console.error('Unable to persist pending whiteboard edits:', error);
  }
};

const addPendingOperation = (groupId, operation) => {
  const operations = getPendingOperations(groupId);
  if (!operations.some((item) => item.operationId === operation.operationId)) {
    operations.push(operation);
    savePendingOperations(groupId, operations);
  }
  return operations;
};

const removePendingOperation = (groupId, operationId) => {
  const operations = getPendingOperations(groupId)
    .filter((operation) => operation.operationId !== operationId);
  savePendingOperations(groupId, operations);
  return operations;
};

const rebasePendingOperations = (pending, elements, appliedOperationIds) => {
  const elementMap = new Map(elements.map((element) => [element.elementId, { ...element }]));
  const operations = [];
  let conflictCount = 0;

  for (const operation of pending) {
    if (appliedOperationIds.has(operation.operationId)) continue;
    const element = elementMap.get(operation.elementId);

    if (operation.operationType === 'create') {
      if (element) {
        if (element.lastOperationId !== operation.operationId) conflictCount += 1;
        continue;
      }
      elementMap.set(operation.elementId, {
        elementId: operation.elementId,
        type: operation.elementType,
        properties: operation.properties,
        version: 1,
        isDeleted: false,
      });
      operations.push(operation);
      continue;
    }

    if (!element || element.isDeleted) {
      conflictCount += 1;
      continue;
    }

    if (operation.operationType === 'update') {
      const beforeProperties = operation.beforeProperties || {};
      const nextProperties = { ...element.properties };
      const changedKeys = new Set([
        ...Object.keys(beforeProperties),
        ...Object.keys(operation.properties || {}),
      ]);

      for (const key of changedKeys) {
        const hadValue = Object.prototype.hasOwnProperty.call(beforeProperties, key);
        const hasValue = Object.prototype.hasOwnProperty.call(operation.properties || {}, key);
        const beforeValue = beforeProperties[key];
        const nextValue = operation.properties?.[key];
        if (hadValue === hasValue && JSON.stringify(beforeValue) === JSON.stringify(nextValue)) continue;
        if (hasValue) nextProperties[key] = nextValue;
        else delete nextProperties[key];
      }

      operation.baseVersion = element.version;
      operation.beforeProperties = element.properties;
      operation.properties = nextProperties;
      elementMap.set(operation.elementId, {
        ...element,
        properties: nextProperties,
        version: element.version + 1,
      });
      operations.push(operation);
      continue;
    }

    if (operation.operationType === 'delete') {
      operation.baseVersion = element.version;
      operation.beforeProperties = element.properties;
      operation.properties = element.properties;
      elementMap.set(operation.elementId, {
        ...element,
        version: element.version + 1,
        isDeleted: true,
      });
      operations.push(operation);
      continue;
    }

    conflictCount += 1;
  }

  return { operations, conflictCount };
};

const whiteboardService = {
  createOrGetWhiteboard,
  updateWhiteboardTitle,
  uploadWhiteboardImage,
  getPendingOperations,
  savePendingOperations,
  addPendingOperation,
  removePendingOperation,
  rebasePendingOperations,
};

export default whiteboardService;
