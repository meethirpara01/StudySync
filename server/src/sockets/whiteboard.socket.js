const logger = require('../utils/logger');
const whiteboardService = require('../services/whiteboard.service');

const roomForGroup = (groupId) => `whiteboard_${groupId}`;
const operationRateLimit = 40;
const cursorIntervalMs = 50;
const operationWindowMs = 1000;

const colorForUser = (userId) => {
  let hash = 0;
  for (const character of userId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return `hsl(${hash % 360} 65% 45%)`;
};

const handleWhiteboardSocket = (io) => {
  const operationWindows = new Map();
  const lastCursorUpdates = new Map();

  const getPresence = async (groupId) => {
    const sockets = await io.in(roomForGroup(groupId)).fetchSockets();
    const users = new Map();

    for (const socket of sockets) {
      const user = socket.data.whiteboardUser;
      if (!user) continue;
      const userId = user.id;
      users.set(userId, {
        id: userId,
        name: user.name,
        avatar: user.avatar || '',
        color: colorForUser(userId),
      });
    }

    return [...users.values()];
  };

  const emitPresence = async (groupId) => {
    io.to(roomForGroup(groupId)).emit('whiteboard:presence', await getPresence(groupId));
  };

  io.on('connection', (socket) => {
    const sendFailure = (callback, error) => {
      const message = error.statusCode
        ? error.message
        : 'Whiteboard request failed. Please try again.';
      socket.emit('whiteboard:error', { message, statusCode: error.statusCode || 500 });
      if (typeof callback === 'function') {
        callback({ ok: false, message, statusCode: error.statusCode || 500 });
      }
    };

    const requireJoinedGroup = (groupId) => {
      const joinedGroupId = socket.data.whiteboardGroupId;
      if (!joinedGroupId || joinedGroupId !== String(groupId)) {
        throw Object.assign(new Error('Join this group whiteboard before editing'), { statusCode: 403 });
      }
    };

    socket.on('whiteboard:join', async (data, callback) => {
      const groupId = data?.groupId;
      try {
        if (!groupId) {
          throw Object.assign(new Error('Study group ID is required'), { statusCode: 400 });
        }

        const state = await whiteboardService.getState(groupId, socket.user._id);
        const previousGroupId = socket.data.whiteboardGroupId;
        if (previousGroupId && previousGroupId !== String(groupId)) {
          socket.leave(roomForGroup(previousGroupId));
          await emitPresence(previousGroupId);
        }

        socket.join(roomForGroup(groupId));
        socket.data.whiteboardGroupId = String(groupId);
        const joinedPayload = { ...state, presence: [] };
        if (typeof callback === 'function') callback({ ok: true, state: joinedPayload });
        emitPresence(groupId).catch((error) => {
          logger.warn(`Unable to refresh whiteboard presence for ${groupId}: ${error.message}`);
        });
      } catch (error) {
        logger.warn(`Whiteboard join denied for ${socket.user._id}: ${error.message}`);
        sendFailure(callback, error);
      }
    });

    socket.on('whiteboard:leave', async (data) => {
      const groupId = socket.data.whiteboardGroupId;
      if (!groupId || (data?.groupId && String(data.groupId) !== groupId)) return;
      socket.leave(roomForGroup(groupId));
      socket.data.whiteboardGroupId = null;
      await emitPresence(groupId);
    });

    socket.on('whiteboard:operation', async (data, callback) => {
      try {
        const groupId = String(data?.groupId || '');
        requireJoinedGroup(groupId);

        const now = Date.now();
        const currentWindow = operationWindows.get(socket.id) || { startedAt: now, count: 0 };
        if (now - currentWindow.startedAt >= operationWindowMs) {
          currentWindow.startedAt = now;
          currentWindow.count = 0;
        }
        currentWindow.count += 1;
        operationWindows.set(socket.id, currentWindow);
        if (currentWindow.count > operationRateLimit) {
          throw Object.assign(new Error('Too many whiteboard edits. Please slow down.'), { statusCode: 429 });
        }

        const result = await whiteboardService.applyOperation(
          groupId,
          socket.user._id,
          data.operation
        );
        if (!result.duplicate) {
          io.to(roomForGroup(groupId)).emit('whiteboard:operation', result);
        }
        if (typeof callback === 'function') callback({ ok: true, result });
      } catch (error) {
        logger.warn(`Whiteboard operation rejected for ${socket.user._id}: ${error.message}`);
        sendFailure(callback, error);
      }
    });

    const handleHistoryOperation = async (eventName, methodName, data, callback) => {
      try {
        const groupId = String(data?.groupId || '');
        requireJoinedGroup(groupId);
        const result = await whiteboardService[methodName](
          groupId,
          socket.user._id,
          data.operationId
        );
        io.to(roomForGroup(groupId)).emit(eventName, result);
        if (typeof callback === 'function') callback({ ok: true, result });
      } catch (error) {
        sendFailure(callback, error);
      }
    };

    socket.on('whiteboard:undo', (data, callback) => {
      handleHistoryOperation('whiteboard:undo', 'undo', data, callback);
    });
    socket.on('whiteboard:redo', (data, callback) => {
      handleHistoryOperation('whiteboard:redo', 'redo', data, callback);
    });

    socket.on('whiteboard:cursor-move', (data) => {
      const groupId = socket.data.whiteboardGroupId;
      const now = Date.now();
      const lastUpdate = lastCursorUpdates.get(socket.id) || 0;
      if (!groupId || now - lastUpdate < cursorIntervalMs) return;
      if (!Number.isFinite(data?.x) || !Number.isFinite(data?.y) ||
        Math.abs(data.x) > 100000 || Math.abs(data.y) > 100000) return;

      lastCursorUpdates.set(socket.id, now);
      const userId = socket.user._id.toString();
      socket.to(roomForGroup(groupId)).emit('whiteboard:cursor-update', {
        user: {
          id: userId,
          name: socket.user.name,
          color: colorForUser(userId),
        },
        x: data.x,
        y: data.y,
      });
    });

    socket.on('disconnect', async () => {
      const groupId = socket.data.whiteboardGroupId;
      operationWindows.delete(socket.id);
      lastCursorUpdates.delete(socket.id);
      if (groupId) await emitPresence(groupId);
    });
  });
};

module.exports = handleWhiteboardSocket;
