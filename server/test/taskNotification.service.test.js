const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const TaskNotification = require('../src/models/taskNotification.model');
const taskNotificationRepository = require('../src/repositories/taskNotification.repository');
const taskNotificationService = require('../src/services/taskNotification.service');
const taskService = require('../src/services/task.service');

const originalCreateNotifications = taskNotificationRepository.createNotifications;
const originalFindDeadlineTasks = taskNotificationRepository.findDeadlineTasks;
const originalGetBoard = taskService.getBoard;

afterEach(() => {
  taskNotificationRepository.createNotifications = originalCreateNotifications;
  taskNotificationRepository.findDeadlineTasks = originalFindDeadlineTasks;
  taskService.getBoard = originalGetBoard;
});

test('notification records enforce one stable event key and default to unread', () => {
  const eventKeyIndex = TaskNotification.schema.indexes().find(
    ([fields, options]) => fields.eventKey === 1 && options.unique
  );
  assert.ok(eventKeyIndex);
  assert.equal(TaskNotification.schema.path('readAt').options.default, null);
});

test('deduplicates recipients and does not notify the actor', async () => {
  taskService.getBoard = async () => ({ permissions: { canViewBoard: true } });
  let inserted;
  taskNotificationRepository.createNotifications = async (notifications) => {
    inserted = notifications;
    return notifications;
  };
  const task = {
    _id: '64b000000000000000000006',
    boardId: '64b000000000000000000005',
    groupId: '64b000000000000000000001',
  };

  const notifications = await taskNotificationService.createTaskNotifications({
    task,
    recipientIds: ['64b000000000000000000003', '64b000000000000000000003', '64b000000000000000000002'],
    actorId: '64b000000000000000000002',
    type: 'assigned',
    message: 'Ticket assigned',
    eventKey: 'task:assigned:event-1',
  });

  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].recipientId, '64b000000000000000000003');
  assert.equal(inserted[0].eventKey, 'task:assigned:event-1:64b000000000000000000003');
  assert.equal(notifications.length, 1);
});

test('does not send ticket details to users without board access', async () => {
  let inserted = false;
  taskService.getBoard = async () => {
    const error = new Error('You cannot view this task board');
    error.statusCode = 403;
    throw error;
  };
  taskNotificationRepository.createNotifications = async () => {
    inserted = true;
    return [];
  };

  const notifications = await taskNotificationService.createTaskNotifications({
    task: {
      _id: '64b000000000000000000006',
      boardId: '64b000000000000000000005',
      groupId: '64b000000000000000000001',
    },
    recipientIds: ['64b000000000000000000003'],
    type: 'assigned',
    message: 'Ticket assigned',
    eventKey: 'task:assigned:event-2',
  });

  assert.deepEqual(notifications, []);
  assert.equal(inserted, false);
});

test('generates idempotent deadline notifications for approaching and missed due dates', async () => {
  const dueDate = new Date('2026-12-06T00:00:00.000Z');
  const task = {
    _id: '64b000000000000000000006',
    boardId: '64b000000000000000000005',
    groupId: '64b000000000000000000001',
    assigneeId: '64b000000000000000000003',
    ticketKey: 'STUDY-100',
    title: 'Review notes',
    dueDate,
  };
  const batches = [];
  taskService.getBoard = async () => ({ permissions: { canViewBoard: true } });
  taskNotificationRepository.findDeadlineTasks = async () => ({
    approaching: [task],
    overdue: [task],
  });
  taskNotificationRepository.createNotifications = async (notifications) => {
    batches.push(...notifications);
    return notifications;
  };

  const result = await taskNotificationService.processDeadlineNotifications(
    new Date('2026-12-05T12:00:00.000Z')
  );

  assert.deepEqual(batches.map(({ type }) => type), [
    'deadline_approaching',
    'deadline_missed',
  ]);
  assert.equal(new Set(batches.map(({ eventKey }) => eventKey)).size, 2);
  assert.equal(result.length, 2);
});
