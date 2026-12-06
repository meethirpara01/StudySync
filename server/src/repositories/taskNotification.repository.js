const Task = require('../models/task.model');
const TaskNotification = require('../models/taskNotification.model');

class TaskNotificationRepository {
  async createNotifications(notifications) {
    if (!notifications.length) return [];
    const operations = notifications.map((notification) => ({
      updateOne: {
        filter: { eventKey: notification.eventKey },
        update: { $setOnInsert: notification },
        upsert: true,
      },
    }));
    let result;
    try {
      result = await TaskNotification.bulkWrite(operations, { ordered: false });
    } catch (error) {
      if (error.code !== 11000) throw error;
      if (!error.result) throw error;
      result = error.result;
    }

    const insertedEventKeys = Object.keys(result.upsertedIds || {})
      .map(Number)
      .map((index) => notifications[index]?.eventKey)
      .filter(Boolean);
    if (!insertedEventKeys.length) return [];
    return await TaskNotification.find({
      eventKey: { $in: insertedEventKeys },
    })
      .sort({ createdAt: -1, _id: -1 })
      .populate('taskId', 'ticketKey title statusId')
      .populate('actorId', 'name')
      .lean();
  }

  async listForUser(boardId, groupId, recipientId, limit = 30) {
    const [notifications, unreadCount] = await Promise.all([
      TaskNotification.find({ boardId, groupId, recipientId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .populate('taskId', 'ticketKey title statusId')
        .populate('actorId', 'name')
        .lean(),
      TaskNotification.countDocuments({ boardId, groupId, recipientId, readAt: null }),
    ]);
    return { notifications, unreadCount };
  }

  async markRead(boardId, groupId, recipientId, notificationId, readAt) {
    return await TaskNotification.findOneAndUpdate(
      { _id: notificationId, boardId, groupId, recipientId },
      { $set: { readAt } },
      { returnDocument: 'after' }
    ).lean();
  }

  async markAllRead(boardId, groupId, recipientId, readAt) {
    const result = await TaskNotification.updateMany(
      { boardId, groupId, recipientId, readAt: null },
      { $set: { readAt } }
    );
    return result.modifiedCount;
  }

  async findDeadlineTasks(now, within) {
    const statusesNotDone = { $nin: ['done'] };
    const filter = {
      deletedAt: null,
      assigneeId: { $ne: null },
      statusId: statusesNotDone,
      dueDate: { $ne: null },
    };
    const [approaching, overdue] = await Promise.all([
      Task.find({ ...filter, dueDate: { $gt: now, $lte: within } })
        .select('_id boardId groupId ticketKey title dueDate assigneeId')
        .lean(),
      Task.find({ ...filter, dueDate: { $lt: now } })
        .select('_id boardId groupId ticketKey title dueDate assigneeId')
        .lean(),
    ]);
    return { approaching, overdue };
  }
}

module.exports = new TaskNotificationRepository();
