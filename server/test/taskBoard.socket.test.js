const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const taskService = require('../src/services/task.service');
const logger = require('../src/utils/logger');
const {
  handleTaskBoardSocket,
  revokeUnauthorizedTaskBoardAccess,
  taskBoardRoomName,
} = require('../src/sockets/taskBoard.socket');

const groupId = '64b000000000000000000001';
const userId = '64b000000000000000000002';
const originalGetBoard = taskService.getBoard;
const originalWarn = logger.warn;

const createSocket = () => {
  const handlers = new Map();
  const rooms = new Set();
  const emitted = [];
  return {
    user: { _id: userId },
    data: {},
    handlers,
    rooms,
    emitted,
    on: (event, handler) => handlers.set(event, handler),
    join: (room) => rooms.add(room),
    leave: (room) => rooms.delete(room),
    emit: (event, data) => emitted.push({ event, data }),
  };
};

const connectSocket = (socket) => {
  let connectionHandler;
  handleTaskBoardSocket({
    on: (event, handler) => {
      if (event === 'connection') connectionHandler = handler;
    },
  });
  connectionHandler(socket);
};

afterEach(() => {
  taskService.getBoard = originalGetBoard;
  logger.warn = originalWarn;
});

test('joins task update rooms only after authorized board access', async () => {
  taskService.getBoard = async () => ({ permissions: { canViewBoard: true } });
  const socket = createSocket();
  connectSocket(socket);
  let result;

  await socket.handlers.get('task:join-board')(groupId, (response) => { result = response; });

  assert.deepEqual(result, { ok: true });
  assert.ok(socket.rooms.has(taskBoardRoomName(groupId)));
});

test('rejects unauthorized task board room joins', async () => {
  taskService.getBoard = async () => {
    throw new Error('You cannot view this task board');
  };
  logger.warn = () => {};
  const socket = createSocket();
  connectSocket(socket);
  let result;

  await socket.handlers.get('task:join-board')(groupId, (response) => { result = response; });

  assert.equal(result.ok, false);
  assert.equal(socket.rooms.has(taskBoardRoomName(groupId)), false);
  assert.equal(socket.emitted[0].event, 'task:access-denied');
});

test('removes connected clients from task rooms when board access is revoked', async () => {
  let canViewBoard = true;
  taskService.getBoard = async () => {
    if (canViewBoard) return { permissions: { canViewBoard: true } };
    const error = new Error('You cannot view this task board');
    error.statusCode = 403;
    throw error;
  };
  logger.warn = () => {};
  const socket = createSocket();
  let connectionHandler;
  const server = {
    on: (event, handler) => {
      if (event === 'connection') connectionHandler = handler;
    },
    in: (room) => ({
      fetchSockets: async () => (room === taskBoardRoomName(groupId) ? [socket] : []),
    }),
  };
  handleTaskBoardSocket(server);
  connectionHandler(socket);
  await socket.handlers.get('task:join-board')(groupId);
  canViewBoard = false;

  await revokeUnauthorizedTaskBoardAccess(groupId);

  assert.equal(socket.rooms.has(taskBoardRoomName(groupId)), false);
  assert.equal(socket.emitted.at(-1).event, 'task:access-denied');
});
