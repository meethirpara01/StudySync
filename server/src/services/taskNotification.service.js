const mongoose = require('mongoose');
const taskService = require('./task.service');
const taskNotificationRepository = require('../repositories/taskNotification.repository');
const { getIO } = require('../config/socket');

const getId = (value) => value?._id?.toString() || value?.toString() || '';

class TaskNotificationService {
  async createTaskNotifications({
    task,
    recipientIds,
    actorId = null,
    type,
    message,
    eventKey,
  }) {
    const recipients = [...new Set((recipientIds || []).map(getId))]
      .filter((recipientId) => recipientId && recipientId !== getId(actorId));
    if (!recipients.length) return [];
    const authorizedRecipients = [];
    for (const recipientId of recipients) {
      try {
        await taskService.getBoard(task.groupId, recipientId);
        authorizedRecipients.push(recipientId);
      } catch (error) {
        if (error.statusCode !== 403) throw error;
      }
    }
    if (!authorizedRecipients.length) return [];
    const notifications = await taskNotificationRepository.createNotifications(
      authorizedRecipients.map((recipientId) => ({
        boardId: task.boardId,
        groupId: task.groupId,
        taskId: task._id,
        recipientId,
        actorId,
        type,
        message,
        eventKey: `${eventKey}:${recipientId}`,
      }))
    );
    return notifications;
  }

  emitNotifications(notifications) {
    if (!notifications?.length) return;
    const io = getIO();
    notifications.forEach((notification) => {
      io.to(`user_${getId(notification.recipientId)}`).emit('task:notification', {
        notification,
      });
    });
  }

  async listForGroup(groupId, userId) {
    const board = await taskService.getBoard(groupId, userId);
    return await taskNotificationRepository.listForUser(board._id, groupId, userId);
  }

  async markRead(groupId, notificationId, userId) {
    if (!mongoose.isObjectIdOrHexString(notificationId)) {
      const error = new Error('Invalid notification ID');
      error.statusCode = 400;
      throw error;
    }
    const board = await taskService.getBoard(groupId, userId);
    const notification = await taskNotificationRepository.markRead(
      board._id,
      groupId,
      userId,
      notificationId,
      new Date()
    );
    if (!notification) {
      const error = new Error('Notification not found');
      error.statusCode = 404;
      throw error;
    }
    return notification;
  }

  async markAllRead(groupId, userId) {
    const board = await taskService.getBoard(groupId, userId);
    const modifiedCount = await taskNotificationRepository.markAllRead(
      board._id,
      groupId,
      userId,
      new Date()
    );
    return { success: true, modifiedCount };
  }

  async processDeadlineNotifications(now = new Date()) {
    const within = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const { approaching, overdue } = await taskNotificationRepository.findDeadlineTasks(now, within);
    const notifications = [];
    for (const task of approaching) {
      notifications.push(...await this.createTaskNotifications({
        task,
        recipientIds: [task.assigneeId],
        type: 'deadline_approaching',
        message: `${task.ticketKey} is due within 24 hours: ${task.title}`,
        eventKey: `deadline:approaching:${task._id}:${new Date(task.dueDate).toISOString()}`,
      }));
    }
    for (const task of overdue) {
      notifications.push(...await this.createTaskNotifications({
        task,
        recipientIds: [task.assigneeId],
        type: 'deadline_missed',
        message: `${task.ticketKey} is overdue: ${task.title}`,
        eventKey: `deadline:missed:${task._id}:${new Date(task.dueDate).toISOString()}`,
      }));
    }
    return notifications;
  }
}

module.exports = new TaskNotificationService();
