const asyncHandler = require('../utils/asyncHandler');
const taskService = require('../services/task.service');
const taskNotificationService = require('../services/taskNotification.service');
const { service: taskAttachmentService } = require('../services/taskAttachment.service');
const { getIO } = require('../config/socket');
const {
  revokeUnauthorizedTaskBoardAccess,
  taskBoardRoomName,
} = require('../sockets/taskBoard.socket');

const emitTaskBoardEvent = (groupId, eventName, payload) => {
  getIO().to(taskBoardRoomName(groupId)).emit(eventName, {
    ...payload,
    groupId: groupId.toString(),
  });
};

const getId = (value) => value?._id?.toString() || value?.toString() || '';

const emitNotifications = (notifications) => {
  taskNotificationService.emitNotifications(notifications);
};

const getTaskBoard = asyncHandler(async (req, res) => {
  const board = await taskService.getBoard(req.params.groupId, req.user._id);
  res.json(board);
});

const updateBoardProfile = asyncHandler(async (req, res) => {
  const board = await taskService.updateBoardProfile(
    req.params.groupId,
    req.user._id,
    req.body
  );
  emitTaskBoardEvent(req.params.groupId, 'task:board:updated', {
    board,
    actorId: req.user._id.toString(),
  });
  res.json(board);
});

const updateWorkflowStatuses = asyncHandler(async (req, res) => {
  const board = await taskService.updateWorkflowStatuses(
    req.params.groupId,
    req.user._id,
    req.body
  );
  emitTaskBoardEvent(req.params.groupId, 'task:board:updated', {
    board,
    actorId: req.user._id.toString(),
  });
  res.json(board);
});

const listTasks = asyncHandler(async (req, res) => {
  const result = await taskService.listTasks(req.params.groupId, req.user._id, req.query);
  res.json(result);
});

const bulkUpdateTasks = asyncHandler(async (req, res) => {
  const result = await taskService.bulkUpdateTasks(
    req.params.groupId,
    req.user._id,
    req.body
  );
  const notifications = [];
  result.tasks.forEach((task) => emitTaskBoardEvent(task.groupId, 'task:updated', { task }));
  for (const { task, previousStatusId, previousSprintId } of result.changed) {
    const assigneeId = getId(task.assigneeId);
    const timestamp = new Date(task.updatedAt || Date.now()).getTime();
    if (task.statusId !== previousStatusId && assigneeId) {
      notifications.push(...await taskNotificationService.createTaskNotifications({
        task,
        recipientIds: [assigneeId],
        actorId: req.user._id,
        type: 'status_changed',
        message: `${task.ticketKey} changed status to ${task.statusId}`,
        eventKey: `task:status:${task._id}:${task.statusId}:${timestamp}`,
      }));
    }
    if (getId(task.sprintId) && getId(task.sprintId) !== previousSprintId && assigneeId) {
      notifications.push(...await taskNotificationService.createTaskNotifications({
        task,
        recipientIds: [assigneeId],
        actorId: req.user._id,
        type: 'sprint_added',
        message: `${task.ticketKey} was added to a sprint`,
        eventKey: `task:sprint:${task._id}:${getId(task.sprintId)}:${timestamp}`,
      }));
    }
  }
  emitNotifications(notifications);
  res.json({ tasks: result.tasks });
});

const getTaskReport = asyncHandler(async (req, res) => {
  const report = await taskService.getTaskReport(
    req.params.groupId,
    req.user._id,
    req.query
  );
  res.json(report);
});

const getBoardSettings = asyncHandler(async (req, res) => {
  const settings = await taskService.getBoardSettings(req.params.groupId, req.user._id);
  res.json(settings);
});

const updateBoardSettings = asyncHandler(async (req, res) => {
  const settings = await taskService.updateBoardSettings(
    req.params.groupId,
    req.user._id,
    req.body
  );
  await revokeUnauthorizedTaskBoardAccess(req.params.groupId);
  emitTaskBoardEvent(req.params.groupId, 'task:permissions:updated', {
    ...settings,
    actorId: req.user._id.toString(),
  });
  res.json(settings);
});

const listTaskNotifications = asyncHandler(async (req, res) => {
  const result = await taskNotificationService.listForGroup(req.params.groupId, req.user._id);
  res.json(result);
});

const markTaskNotificationRead = asyncHandler(async (req, res) => {
  const notification = await taskNotificationService.markRead(
    req.params.groupId,
    req.params.notificationId,
    req.user._id
  );
  res.json(notification);
});

const markAllTaskNotificationsRead = asyncHandler(async (req, res) => {
  const result = await taskNotificationService.markAllRead(req.params.groupId, req.user._id);
  res.json(result);
});

const restoreDefaultBoardSettings = asyncHandler(async (req, res) => {
  const settings = await taskService.restoreDefaultBoardSettings(
    req.params.groupId,
    req.user._id
  );
  await revokeUnauthorizedTaskBoardAccess(req.params.groupId);
  emitTaskBoardEvent(req.params.groupId, 'task:permissions:updated', {
    ...settings,
    actorId: req.user._id.toString(),
  });
  res.json(settings);
});

const listSprints = asyncHandler(async (req, res) => {
  const sprints = await taskService.listSprints(req.params.groupId, req.user._id);
  res.json(sprints);
});

const createSprint = asyncHandler(async (req, res) => {
  const sprint = await taskService.createSprint(req.params.groupId, req.user._id, req.body);
  emitTaskBoardEvent(req.params.groupId, 'task:sprints:updated', { action: 'created', sprint });
  res.status(201).json(sprint);
});

const updateSprint = asyncHandler(async (req, res) => {
  const sprint = await taskService.updateSprint(req.params.sprintId, req.user._id, req.body);
  emitTaskBoardEvent(sprint.groupId, 'task:sprints:updated', { action: 'updated', sprint });
  res.json(sprint);
});

const startSprint = asyncHandler(async (req, res) => {
  const sprint = await taskService.startSprint(req.params.sprintId, req.user._id);
  emitTaskBoardEvent(sprint.groupId, 'task:sprints:updated', { action: 'started', sprint });
  res.json(sprint);
});

const completeSprint = asyncHandler(async (req, res) => {
  const sprint = await taskService.completeSprint(req.params.sprintId, req.user._id);
  emitTaskBoardEvent(sprint.groupId, 'task:sprints:updated', { action: 'completed', sprint });
  res.json(sprint);
});

const deleteSprint = asyncHandler(async (req, res) => {
  const result = await taskService.deleteSprint(req.params.sprintId, req.user._id);
  emitTaskBoardEvent(result.groupId, 'task:sprints:updated', {
    action: 'deleted',
    sprintId: result.sprintId,
  });
  res.json(result);
});

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.params.groupId, req.user._id, req.body);
  emitTaskBoardEvent(task.groupId, 'task:created', { task });
  if (task.assigneeId) {
    const notifications = await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [task.assigneeId],
      actorId: req.user._id,
      type: 'assigned',
      message: `You were assigned ${task.ticketKey}: ${task.title}`,
      eventKey: `task:assigned:${task._id}:${new Date(task.updatedAt || Date.now()).getTime()}`,
    });
    if (getId(task.sprintId)) {
      notifications.push(...await taskNotificationService.createTaskNotifications({
        task,
        recipientIds: [task.assigneeId],
        actorId: req.user._id,
        type: 'sprint_added',
        message: `${task.ticketKey} was added to a sprint`,
        eventKey: `task:sprint:${task._id}:${getId(task.sprintId)}:${new Date(task.updatedAt || Date.now()).getTime()}`,
      }));
    }
    emitNotifications(notifications);
  }
  res.status(201).json(task);
});

const getTask = asyncHandler(async (req, res) => {
  const result = await taskService.getTask(req.params.taskId, req.user._id);
  res.json(result);
});

const updateTask = asyncHandler(async (req, res) => {
  const { task: previousTask } = await taskService.getTask(req.params.taskId, req.user._id);
  const task = await taskService.updateTask(req.params.taskId, req.user._id, req.body);
  emitTaskBoardEvent(task.groupId, 'task:updated', { task });
  const notifications = [];
  const timestamp = new Date(task.updatedAt || Date.now()).getTime();
  const previousAssigneeId = getId(previousTask.assigneeId);
  const assigneeId = getId(task.assigneeId);
  if (assigneeId && assigneeId !== previousAssigneeId) {
    notifications.push(...await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [assigneeId],
      actorId: req.user._id,
      type: 'assigned',
      message: `You were assigned ${task.ticketKey}: ${task.title}`,
      eventKey: `task:assigned:${task._id}:${timestamp}`,
    }));
  }
  if (task.statusId !== previousTask.statusId && assigneeId) {
    notifications.push(...await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [assigneeId],
      actorId: req.user._id,
      type: 'status_changed',
      message: `${task.ticketKey} changed status to ${task.statusId}`,
      eventKey: `task:status:${task._id}:${task.statusId}:${timestamp}`,
    }));
  }
  const sprintChanged = getId(task.sprintId) !== getId(previousTask.sprintId);
  const assigneeChanged = assigneeId !== previousAssigneeId;
  if (getId(task.sprintId) && (sprintChanged || assigneeChanged) && assigneeId) {
    notifications.push(...await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [assigneeId],
      actorId: req.user._id,
      type: 'sprint_added',
      message: `${task.ticketKey} was added to a sprint`,
      eventKey: `task:sprint:${task._id}:${getId(task.sprintId)}:${timestamp}`,
    }));
  }
  emitNotifications(notifications);
  res.json(task);
});

const moveTask = asyncHandler(async (req, res) => {
  const { task: previousTask } = await taskService.getTask(req.params.taskId, req.user._id);
  const task = await taskService.moveTask(req.params.taskId, req.user._id, req.body);
  emitTaskBoardEvent(task.groupId, 'task:updated', { task });
  if (task.statusId !== previousTask.statusId && task.assigneeId) {
    const notifications = await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [task.assigneeId],
      actorId: req.user._id,
      type: 'status_changed',
      message: `${task.ticketKey} changed status to ${task.statusId}`,
      eventKey: `task:status:${task._id}:${task.statusId}:${new Date(task.updatedAt || Date.now()).getTime()}`,
    });
    emitNotifications(notifications);
  }
  res.json(task);
});

const moveTaskToBacklog = asyncHandler(async (req, res) => {
  const task = await taskService.moveTaskToBacklog(req.params.taskId, req.user._id);
  emitTaskBoardEvent(task.groupId, 'task:updated', { task });
  const assigneeId = getId(task.assigneeId);
  if (assigneeId) {
    const notifications = await taskNotificationService.createTaskNotifications({
      task,
      recipientIds: [assigneeId],
      actorId: req.user._id,
      type: 'status_changed',
      message: `${task.ticketKey} was moved to the backlog`,
      eventKey: `task:backlog:${task._id}:${new Date(task.updatedAt || Date.now()).getTime()}`,
    });
    emitNotifications(notifications);
  }
  res.json(task);
});

const deleteTask = asyncHandler(async (req, res) => {
  const result = await taskService.deleteTask(req.params.taskId, req.user._id);
  emitTaskBoardEvent(result.groupId, 'task:deleted', {
    taskId: result.taskId,
    parentTaskId: result.parentTaskId,
  });
  res.json(result);
});

const uploadTaskAttachment = asyncHandler(async (req, res) => {
  const result = await taskAttachmentService.upload(
    req.params.taskId,
    req.user._id,
    req.file
  );
  emitTaskBoardEvent(result.task.groupId, 'task:updated', { task: result.task });
  res.status(201).json(result);
});

const removeTaskAttachment = asyncHandler(async (req, res) => {
  const result = await taskAttachmentService.remove(
    req.params.taskId,
    req.params.fileId,
    req.user._id
  );
  emitTaskBoardEvent(result.task.groupId, 'task:updated', { task: result.task });
  res.json(result);
});

const getTaskAttachment = asyncHandler(async (req, res, next) => {
  const { file, stream } = await taskAttachmentService.openForTask(
    req.params.taskId,
    req.params.fileId,
    req.user._id
  );
  const name = encodeURIComponent(file.metadata.name || 'attachment')
    .replace(/[!'()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );
  res.set({
    'Content-Type': 'application/octet-stream',
    'Content-Length': file.length,
    'Content-Disposition': `attachment; filename="attachment"; filename*=UTF-8''${name}`,
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  });
  stream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    next(error);
  });
  stream.pipe(res);
});

const listTaskComments = asyncHandler(async (req, res) => {
  const result = await taskService.listTaskComments(req.params.taskId, req.user._id, req.query);
  res.json(result);
});

const createTaskComment = asyncHandler(async (req, res) => {
  const { task } = await taskService.getTask(req.params.taskId, req.user._id);
  const comment = await taskService.createTaskComment(req.params.taskId, req.user._id, req.body);
  emitTaskBoardEvent(comment.groupId, 'task:comment:created', {
    taskId: comment.taskId.toString(),
    comment,
  });
  if (comment.mentions?.length) {
    const notifications = await taskNotificationService.createTaskNotifications({
      task: { _id: comment.taskId, boardId: comment.boardId, groupId: comment.groupId },
      recipientIds: comment.mentions.map(getId),
      actorId: req.user._id,
      type: 'mentioned',
      message: `You were mentioned in a comment on ${task.ticketKey}`,
      eventKey: `comment:mention:${comment._id}`,
    });
    emitNotifications(notifications);
  }
  res.status(201).json(comment);
});

const updateTaskComment = asyncHandler(async (req, res) => {
  const { task } = await taskService.getTask(req.params.taskId, req.user._id);
  const comment = await taskService.updateTaskComment(
    req.params.taskId,
    req.params.commentId,
    req.user._id,
    req.body
  );
  emitTaskBoardEvent(comment.groupId, 'task:comment:updated', {
    taskId: comment.taskId.toString(),
    comment,
  });
  if (comment.mentions?.length) {
    const notifications = await taskNotificationService.createTaskNotifications({
      task: { _id: comment.taskId, boardId: comment.boardId, groupId: comment.groupId },
      recipientIds: comment.mentions.map(getId),
      actorId: req.user._id,
      type: 'mentioned',
      message: `You were mentioned in a comment on ${task.ticketKey}`,
      eventKey: `comment:mention:${comment._id}`,
    });
    emitNotifications(notifications);
  }
  res.json(comment);
});

const deleteTaskComment = asyncHandler(async (req, res) => {
  const result = await taskService.deleteTaskComment(
    req.params.taskId,
    req.params.commentId,
    req.user._id
  );
  emitTaskBoardEvent(result.groupId, 'task:comment:deleted', {
    taskId: result.taskId,
    commentId: result.commentId,
  });
  res.json(result);
});

const listTaskActivity = asyncHandler(async (req, res) => {
  const result = await taskService.listTaskActivity(req.params.taskId, req.user._id, req.query);
  res.json(result);
});

module.exports = {
  getTaskBoard,
  updateBoardProfile,
  updateWorkflowStatuses,
  listTasks,
  bulkUpdateTasks,
  getTaskReport,
  getBoardSettings,
  updateBoardSettings,
  restoreDefaultBoardSettings,
  listTaskNotifications,
  markTaskNotificationRead,
  markAllTaskNotificationsRead,
  listSprints,
  createSprint,
  updateSprint,
  startSprint,
  completeSprint,
  deleteSprint,
  createTask,
  getTask,
  updateTask,
  moveTask,
  moveTaskToBacklog,
  deleteTask,
  uploadTaskAttachment,
  removeTaskAttachment,
  getTaskAttachment,
  listTaskComments,
  createTaskComment,
  updateTaskComment,
  deleteTaskComment,
  listTaskActivity,
};
