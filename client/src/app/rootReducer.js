import { combineReducers } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import groupReducer from '../features/groups/groupSlice';
import chatReducer from '../features/chat/chatSlice';
import aiReducer from '../features/ai/aiSlice';
import whiteboardReducer from '../features/whiteboard/whiteboardSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  groups: groupReducer,
  chat: chatReducer,
  ai: aiReducer,
  whiteboard: whiteboardReducer,
});

export default rootReducer;
