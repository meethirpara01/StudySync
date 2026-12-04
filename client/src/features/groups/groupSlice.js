import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import groupService from '../../services/groupService';

const initialState = {
  groups: [],
  currentGroup: null,
  isError: false,
  isSuccess: false,
  isLoading: false,
  message: '',
};

const rejectWithError = (error, thunkAPI) => {
  const message =
    error.response?.data?.message ||
    error.message ||
    error.toString();
  return thunkAPI.rejectWithValue(message);
};

export const createGroup = createAsyncThunk('groups/create', async (groupData, thunkAPI) => {
  try {
    return await groupService.createGroup(groupData);
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const getAllGroups = createAsyncThunk('groups/getAll', async (_, thunkAPI) => {
  try {
    return await groupService.getAllGroups();
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const getUserGroups = createAsyncThunk('groups/getUserGroups', async (_, thunkAPI) => {
  try {
    return await groupService.getUserGroups();
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const getGroupById = createAsyncThunk('groups/getById', async (groupId, thunkAPI) => {
  try {
    return await groupService.getGroupById(groupId);
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const requestToJoinGroup = createAsyncThunk('groups/requestToJoin', async (groupId, thunkAPI) => {
  try {
    return await groupService.requestToJoinGroup(groupId);
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const reviewJoinRequest = createAsyncThunk(
  'groups/reviewJoinRequest',
  async ({ groupId, userId, status }, thunkAPI) => {
    try {
      return await groupService.reviewJoinRequest({ groupId, userId, status });
    } catch (error) {
      return rejectWithError(error, thunkAPI);
    }
  }
);

export const approveJoinRequest = createAsyncThunk(
  'groups/approveJoinRequest',
  async ({ groupId, userId }, thunkAPI) => {
    try {
      return await groupService.approveJoinRequest(groupId, userId);
    } catch (error) {
      return rejectWithError(error, thunkAPI);
    }
  }
);

export const rejectJoinRequest = createAsyncThunk(
  'groups/rejectJoinRequest',
  async ({ groupId, userId }, thunkAPI) => {
    try {
      return await groupService.rejectJoinRequest(groupId, userId);
    } catch (error) {
      return rejectWithError(error, thunkAPI);
    }
  }
);

export const acceptInvite = createAsyncThunk('groups/acceptInvite', async (groupId, thunkAPI) => {
  try {
    return await groupService.acceptInvite(groupId);
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const declineInvite = createAsyncThunk('groups/declineInvite', async (groupId, thunkAPI) => {
  try {
    return await groupService.declineInvite(groupId);
  } catch (error) {
    return rejectWithError(error, thunkAPI);
  }
});

export const leaveGroup = createAsyncThunk(
  'groups/leave',
  async ({ groupId, options }, thunkAPI) => {
    try {
      return await groupService.leaveGroup(groupId, options);
    } catch (error) {
      return rejectWithError(error, thunkAPI);
    }
  }
);

const updateGroupInList = (state, group) => {
  const index = state.groups.findIndex((item) => item._id === group?._id);
  if (index !== -1) state.groups[index] = { ...state.groups[index], ...group };
};

export const groupSlice = createSlice({
  name: 'groups',
  initialState,
  reducers: {
    reset: (state) => {
      state.isLoading = false;
      state.isSuccess = false;
      state.isError = false;
      state.message = '';
      state.currentGroup = null;
    },
    setCurrentGroup: (state, action) => {
      state.currentGroup = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(createGroup.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(createGroup.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isSuccess = true;
        state.groups.push(action.payload);
      })
      .addCase(createGroup.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
      })
      .addCase(getAllGroups.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(getAllGroups.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isSuccess = true;
        state.groups = action.payload;
      })
      .addCase(getAllGroups.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
      })
      .addCase(getUserGroups.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(getUserGroups.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isSuccess = true;
        state.groups = action.payload;
      })
      .addCase(getUserGroups.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
      })
      .addCase(getGroupById.pending, (state) => {
        state.isLoading = true;
        state.currentGroup = null;
      })
      .addCase(getGroupById.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isSuccess = true;
        state.currentGroup = action.payload;
      })
      .addCase(getGroupById.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
        state.currentGroup = null;
      })
      .addCase(requestToJoinGroup.fulfilled, (state, action) => {
        updateGroupInList(state, action.payload);
        if (state.currentGroup?._id === action.payload._id) state.currentGroup = action.payload;
      })
      .addCase(reviewJoinRequest.fulfilled, (state, action) => {
        state.currentGroup = action.payload;
        updateGroupInList(state, action.payload);
      })
      .addCase(approveJoinRequest.fulfilled, (state, action) => {
        state.currentGroup = action.payload;
        updateGroupInList(state, action.payload);
      })
      .addCase(rejectJoinRequest.fulfilled, (state, action) => {
        state.currentGroup = action.payload;
        updateGroupInList(state, action.payload);
      })
      .addCase(acceptInvite.fulfilled, (state, action) => {
        state.currentGroup = action.payload;
        updateGroupInList(state, action.payload);
      })
      .addCase(declineInvite.fulfilled, (state) => {
        state.currentGroup = null;
      })
      .addCase(leaveGroup.fulfilled, (state, action) => {
        if (!action.payload) {
          state.groups = state.groups.filter((group) => group._id !== state.currentGroup?._id);
          state.currentGroup = null;
        } else {
          state.currentGroup = action.payload;
          updateGroupInList(state, action.payload);
        }
      });
  },
});

export const { reset, setCurrentGroup } = groupSlice.actions;
export default groupSlice.reducer;
