const taskService = require('../services/task.service');
const logger = require('../utils/logger');

let io;

const taskBoardRoomName = (groupId) => `task_board_${groupId.toString()}`;

const handleTaskBoardSocket = (socketServer) => {
  io = socketServer;
  io.on('connection', (socket) => {
    socket.data.taskBoardUserId = socket.user._id.toString();

    socket.on('task:join-board', async (groupId, callback) => {
      const groupKey = groupId?.toString();
      if (!groupKey) {
        if (typeof callback === 'function') callback({ ok: false, message: 'Invalid task board' });
        return;
      }

      try {
        const board = await taskService.getBoard(groupKey, socket.user._id);
        if (!board.permissions?.canViewBoard) {
          throw new Error('Task board access denied');
        }
        socket.join(taskBoardRoomName(groupKey));
        socket.data.taskBoardGroupId = groupKey;
        if (typeof callback === 'function') callback({ ok: true });
      } catch (error) {
        logger.warn(`Denied task board socket access for user ${socket.user._id} to group ${groupKey}: ${error.message}`);
        socket.leave(taskBoardRoomName(groupKey));
        socket.data.taskBoardGroupId = null;
        socket.emit('task:access-denied', { groupId: groupKey });
        if (typeof callback === 'function') {
          callback({ ok: false, message: 'You do not have access to this task board' });
        }
      }
    });

    socket.on('task:leave-board', (groupId) => {
      if (!groupId) return;
      const groupKey = groupId.toString();
      socket.leave(taskBoardRoomName(groupKey));
      if (socket.data.taskBoardGroupId === groupKey) socket.data.taskBoardGroupId = null;
    });
  });
};

const revokeUnauthorizedTaskBoardAccess = async (groupId) => {
  if (!io) return;
  const groupKey = groupId.toString();
  const sockets = await io.in(taskBoardRoomName(groupKey)).fetchSockets();
  for (const socket of sockets) {
    try {
      const board = await taskService.getBoard(groupKey, socket.data.taskBoardUserId);
      if (board.permissions?.canViewBoard) continue;
    } catch (error) {
      logger.warn(`Revoking task board socket access for user ${socket.data.taskBoardUserId} to group ${groupKey}: ${error.message}`);
    }
    socket.leave(taskBoardRoomName(groupKey));
    socket.data.taskBoardGroupId = null;
    socket.emit('task:access-denied', { groupId: groupKey });
  }
};

module.exports = {
  handleTaskBoardSocket,
  revokeUnauthorizedTaskBoardAccess,
  taskBoardRoomName,
};
