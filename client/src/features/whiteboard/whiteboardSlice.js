import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import whiteboardService from '../../services/whiteboardService';

const initialState = {
  whiteboard: null,
  requestedGroupId: null,
  elements: [],
  operations: [],
  presence: [],
  cursors: {},
  pendingOperations: [],
  isLoading: false,
  isError: false,
  message: '',
  connectionStatus: 'disconnected',
};

const applyOptimisticOperation = (elements, operation) => {
  const index = elements.findIndex((element) => element.elementId === operation.elementId);
  if (operation.operationType === 'create') {
    if (index === -1) {
      elements.push({
        elementId: operation.elementId,
        type: operation.elementType,
        properties: operation.properties,
        version: 1,
        isDeleted: false,
      });
    }
    return;
  }
  if (index === -1) return;
  if (operation.operationType === 'update') {
    elements[index].properties = operation.properties;
    elements[index].version = operation.baseVersion + 1;
  } else if (operation.operationType === 'delete') {
    elements[index].isDeleted = true;
    elements[index].version = operation.baseVersion + 1;
  }
};

const applyServerResult = (state, result) => {
  const element = result?.element;
  const operation = result?.operation;
  if (element) {
    const index = state.elements.findIndex((item) => item.elementId === element.elementId);
    if (index === -1) {
      state.elements.push(element);
    } else if ((state.elements[index].version || 0) <= element.version) {
      state.elements[index] = element;
    }
  }

  if (operation) {
    const existingIndex = state.operations.findIndex(
      (item) => item.operationId === operation.operationId
    );
    if (existingIndex === -1) state.operations.push(operation);
    else state.operations[existingIndex] = { ...state.operations[existingIndex], ...operation };

    if (operation.undoOf || operation.redoOf) {
      const originalId = operation.undoOf || operation.redoOf;
      const original = state.operations.find((item) => item.operationId === originalId);
      if (original) {
        if (operation.undoOf) {
          original.undoneBy = operation.operationId;
          original.redoneBy = null;
        } else {
          original.redoneBy = operation.operationId;
        }
      }
    }
  }

  if (state.whiteboard && Number.isFinite(result?.boardVersion)) {
    state.whiteboard.version = Math.max(state.whiteboard.version || 0, result.boardVersion);
  }
}

export const createOrGetWhiteboard = createAsyncThunk(
  'whiteboard/createOrGet',
  async (groupId, thunkAPI) => {
    try {
      return await whiteboardService.createOrGetWhiteboard(groupId);
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || error.message || 'Unable to load the whiteboard'
      );
    }
  }
);

export const updateWhiteboardTitle = createAsyncThunk(
  'whiteboard/updateTitle',
  async ({ groupId, title }, thunkAPI) => {
    try {
      return await whiteboardService.updateWhiteboardTitle(groupId, title);
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || error.message || 'Unable to update the title'
      );
    }
  }
);

const whiteboardSlice = createSlice({
  name: 'whiteboard',
  initialState,
  reducers: {
    setWhiteboardState: (state, action) => {
      const { groupId, whiteboard, elements, operations, presence, pendingOperations } = action.payload;
      if (state.requestedGroupId !== groupId) return;

      state.whiteboard = whiteboard;
      state.elements = elements;
      state.operations = operations;
      state.presence = presence || [];
      state.cursors = {};
      state.pendingOperations = pendingOperations || [];
      state.connectionStatus = 'connected';
      state.isError = false;
      state.message = '';
      for (const operation of state.pendingOperations) {
        applyOptimisticOperation(state.elements, operation);
      }
    },
    queueWhiteboardOperation: (state, action) => {
      const { groupId, operation } = action.payload;
      if (state.requestedGroupId !== groupId ||
        state.pendingOperations.some((item) => item.operationId === operation.operationId)) return;
      state.pendingOperations.push(operation);
      applyOptimisticOperation(state.elements, operation);
    },
    acknowledgeWhiteboardOperation: (state, action) => {
      const { operationId, result } = action.payload;
      state.pendingOperations = state.pendingOperations
        .filter((operation) => operation.operationId !== operationId);
      applyServerResult(state, result);
    },
    receiveWhiteboardOperation: (state, action) => {
      applyServerResult(state, action.payload);
    },
    receiveWhiteboardHistoryOperation: (state, action) => {
      applyServerResult(state, action.payload);
    },
    receiveWhiteboardTitle: (state, action) => {
      if (state.whiteboard?._id === action.payload?._id) {
        state.whiteboard = action.payload;
      }
    },
    setWhiteboardPresence: (state, action) => {
      state.presence = action.payload;
      const activeUserIds = new Set(action.payload.map((user) => user.id));
      for (const userId of Object.keys(state.cursors)) {
        if (!activeUserIds.has(userId)) delete state.cursors[userId];
      }
    },
    setWhiteboardCursor: (state, action) => {
      state.cursors[action.payload.user.id] = action.payload;
    },
    setWhiteboardConnectionStatus: (state, action) => {
      state.connectionStatus = action.payload;
    },
    setWhiteboardError: (state, action) => {
      state.isError = true;
      state.message = action.payload;
    },
    clearWhiteboardError: (state) => {
      state.isError = false;
      state.message = '';
    },
    clearWhiteboard: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(createOrGetWhiteboard.pending, (state, action) => {
        state.requestedGroupId = action.meta.arg;
        state.isLoading = true;
        state.isError = false;
        state.message = '';
      })
      .addCase(createOrGetWhiteboard.fulfilled, (state, action) => {
        if (state.requestedGroupId !== action.meta.arg) return;
        state.whiteboard = action.payload;
        state.isLoading = false;
      })
      .addCase(createOrGetWhiteboard.rejected, (state, action) => {
        if (state.requestedGroupId !== action.meta.arg) return;
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload || 'Unable to load the whiteboard';
      })
      .addCase(updateWhiteboardTitle.fulfilled, (state, action) => {
        if (state.requestedGroupId === action.meta.arg.groupId) {
          state.whiteboard = action.payload;
          state.isError = false;
          state.message = '';
        }
      })
      .addCase(updateWhiteboardTitle.rejected, (state, action) => {
        state.isError = true;
        state.message = action.payload || 'Unable to update the title';
      });
  },
});

export const {
  setWhiteboardState,
  queueWhiteboardOperation,
  acknowledgeWhiteboardOperation,
  receiveWhiteboardOperation,
  receiveWhiteboardHistoryOperation,
  receiveWhiteboardTitle,
  setWhiteboardPresence,
  setWhiteboardCursor,
  setWhiteboardConnectionStatus,
  setWhiteboardError,
  clearWhiteboardError,
  clearWhiteboard,
} = whiteboardSlice.actions;
export default whiteboardSlice.reducer;
