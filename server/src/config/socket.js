const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const logger = require('../utils/logger');
const corsOptions = require('./cors');
const handleChatSocket = require('../sockets/chat.socket');
const handleWhiteboardSocket = require('../sockets/whiteboard.socket');
const {
  handleTaskBoardSocket,
  taskBoardRoomName,
} = require('../sockets/taskBoard.socket');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: { ...corsOptions, methods: ['GET', 'POST'] },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = socket.handshake.headers.cookie || '';
      const token = cookies
        .split(';')
        .map((cookie) => cookie.trim())
        .find((cookie) => cookie.startsWith('token='))
        ?.slice('token='.length);

      if (!token) {
        return next(new Error('Not authorized'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return next(new Error('Not authorized'));
      }

      socket.user = user;
      socket.data.whiteboardUser = {
        id: user._id.toString(),
        name: user.name,
        avatar: user.avatar || '',
      };
      next();
    } catch (error) {
      next(new Error('Not authorized'));
    }
  });

  handleChatSocket(io);
  handleWhiteboardSocket(io);
  handleTaskBoardSocket(io);
  io.on('connection', (socket) => {
    socket.join(`user_${socket.user._id}`);
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized');
  }
  return io;
};

const revokeUserGroupAccess = async (groupId, userId) => {
  if (!io) return;

  const sockets = await io.in(`user_${userId}`).fetchSockets();
  for (const socket of sockets) {
    if (socket.data.whiteboardGroupId === groupId.toString()) {
      socket.data.whiteboardGroupId = null;
    }
    if (socket.data.taskBoardGroupId === groupId.toString()) {
      socket.data.taskBoardGroupId = null;
    }
    socket.leave(groupId.toString());
    socket.leave(`notes_${groupId}`);
    socket.leave(`whiteboard_${groupId}`);
    socket.leave(taskBoardRoomName(groupId));
    socket.emit('whiteboard:error', {
      message: 'Your access to this study group was revoked.',
      statusCode: 403,
    });
    socket.emit('group_access_revoked', { groupId: groupId.toString() });
  }
};

const revokeGroupAccess = async (groupId) => {
  if (!io) return;

  const groupRoom = groupId.toString();
  const rooms = await Promise.all([
    io.in(groupRoom).fetchSockets(),
    io.in(`notes_${groupRoom}`).fetchSockets(),
    io.in(taskBoardRoomName(groupRoom)).fetchSockets(),
  ]);
  const sockets = new Map(rooms.flat().map((socket) => [socket.id, socket]));
  for (const socket of sockets.values()) {
    if (socket.data.whiteboardGroupId === groupRoom) {
      socket.data.whiteboardGroupId = null;
    }
    if (socket.data.taskBoardGroupId === groupRoom) {
      socket.data.taskBoardGroupId = null;
    }
    socket.leave(groupRoom);
    socket.leave(`notes_${groupRoom}`);
    socket.leave(`whiteboard_${groupRoom}`);
    socket.leave(taskBoardRoomName(groupRoom));
    socket.emit('whiteboard:error', {
      message: 'This study group is no longer available.',
      statusCode: 403,
    });
    socket.emit('group_access_revoked', { groupId: groupRoom });
  }
};

module.exports = { initSocket, getIO, revokeUserGroupAccess, revokeGroupAccess };
