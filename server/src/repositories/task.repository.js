const TaskBoard = require('../models/taskBoard.model');
const Task = require('../models/task.model');
const TaskComment = require('../models/taskComment.model');
const TaskActivity = require('../models/taskActivity.model');
const Sprint = require('../models/sprint.model');
const User = require('../models/user.model');

const priorityOrder = ['highest', 'high', 'medium', 'low', 'lowest'];
const taskPopulations = [
  { path: 'assigneeId', select: 'name email avatar' },
  { path: 'reporterId', select: 'name email avatar' },
  { path: 'sprintId', select: 'name status startDate endDate' },
  { path: 'parentTaskId', select: 'ticketKey title issueType' },
];

const getCursorCondition = (sortBy, task) => {
  if (sortBy === 'position') {
    return {
      $or: [
        { position: { $gt: task.position } },
        { position: task.position, _id: { $gt: task._id } },
      ],
    };
  }
  if (sortBy === 'priority') {
    const priorityIndex = priorityOrder.indexOf(task.priority);
    const conditions = [];
    if (priorityIndex >= 0 && priorityIndex < priorityOrder.length - 1) {
      conditions.push({ priority: { $in: priorityOrder.slice(priorityIndex + 1) } });
    }
    conditions.push(
      { priority: task.priority, position: { $gt: task.position } },
      { priority: task.priority, position: task.position, _id: { $gt: task._id } }
    );
    return { $or: conditions };
  }
  if (sortBy === 'dueDate') {
    if (!task.dueDate) {
      return {
        dueDate: null,
        $or: [
          { position: { $gt: task.position } },
          { position: task.position, _id: { $gt: task._id } },
        ],
      };
    }
    return {
      $or: [
        { dueDate: { $gt: task.dueDate } },
        { dueDate: null },
        { dueDate: task.dueDate, position: { $gt: task.position } },
        { dueDate: task.dueDate, position: task.position, _id: { $gt: task._id } },
      ],
    };
  }
  const field = sortBy === 'updatedAt' ? 'updatedAt' : 'createdAt';
  return {
    $or: [
      { [field]: { $lt: task[field] } },
      { [field]: task[field], _id: { $lt: task._id } },
    ],
  };
};

class TaskRepository {
  async findBoardByGroupId(groupId) {
    return await TaskBoard.findOne({ groupId }).lean();
  }

  async createBoardForGroup(groupId, ownerId, name, keyPrefix) {
    try {
      return await TaskBoard.findOneAndUpdate(
        { groupId },
        { $setOnInsert: { groupId, createdBy: ownerId, name, keyPrefix } },
        {
          returnDocument: 'after',
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      ).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;

      const existingBoard = await this.findBoardByGroupId(groupId);
      if (existingBoard) return existingBoard;
      throw error;
    }
  }

  async incrementTicketNumber(boardId) {
    return await TaskBoard.findByIdAndUpdate(
      boardId,
      { $inc: { nextTicketNumber: 1 } },
      { returnDocument: 'after' }
    ).lean();
  }

  async updateBoardSettings(boardId, updates) {
    return await TaskBoard.findByIdAndUpdate(
      boardId,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).lean();
  }

  async listSprints(boardId) {
    return await Sprint.aggregate([
      { $match: { boardId, deletedAt: null } },
      {
        $lookup: {
          from: Task.collection.name,
          let: { sprintId: '$_id' },
          pipeline: [{
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$sprintId', '$$sprintId'] },
                  { $eq: ['$deletedAt', null] },
                ],
              },
            },
          }],
          as: 'sprintTasks',
        },
      },
      {
        $addFields: {
          taskCount: { $size: '$sprintTasks' },
          completedTaskCount: {
            $size: {
              $filter: {
                input: '$sprintTasks',
                as: 'task',
                cond: { $eq: ['$$task.statusId', 'done'] },
              },
            },
          },
        },
      },
      { $project: { sprintTasks: 0 } },
      { $sort: { createdAt: -1, _id: -1 } },
    ]);
  }

  async findSprintById(sprintId) {
    return await Sprint.findOne({ _id: sprintId, deletedAt: null }).lean();
  }

  async findActiveSprint(boardId) {
    return await Sprint.findOne({ boardId, status: 'active', deletedAt: null }).lean();
  }

  async countTasksInSprint(sprintId) {
    return await Task.countDocuments({ sprintId, deletedAt: null });
  }

  async countTasksForBoard(boardId) {
    return await Task.countDocuments({ boardId });
  }

  async countTasksByStatus(boardId, statusId, excludeTaskId = null) {
    const filter = { boardId, statusId, deletedAt: null };
    if (excludeTaskId) filter._id = { $ne: excludeTaskId };
    return await Task.countDocuments(filter);
  }

  async getTaskStatusCounts(boardId) {
    return await Task.aggregate([
      { $match: { boardId, deletedAt: null } },
      { $group: { _id: '$statusId', count: { $sum: 1 } } },
    ]);
  }

  async countSubtasks(parentTaskId) {
    return await Task.countDocuments({ parentTaskId, deletedAt: null });
  }

  async createSprint(sprintData) {
    return await Sprint.create(sprintData);
  }

  async updateSprint(sprintId, updates) {
    return await Sprint.findOneAndUpdate(
      { _id: sprintId, deletedAt: null },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).lean();
  }

  async softDeleteSprint(sprintId, deletedAt) {
    return await Sprint.findOneAndUpdate(
      { _id: sprintId, deletedAt: null },
      { $set: { deletedAt } },
      { returnDocument: 'after' }
    ).lean();
  }

  async createTask(taskData) {
    return await Task.create(taskData);
  }

  async findTaskById(taskId) {
    return await Task.findOne({ _id: taskId, deletedAt: null })
      .populate('assigneeId', 'name email avatar')
      .populate('reporterId', 'name email avatar')
      .populate('sprintId', 'name status startDate endDate')
      .populate('parentTaskId', 'ticketKey title issueType')
      .lean();
  }

  async findTasksByIds(boardId, taskIds) {
    return await Task.find({ boardId, _id: { $in: taskIds }, deletedAt: null }).lean();
  }

  async findCursorTask(boardId, cursor) {
    return await Task.findOne({ _id: cursor, boardId, deletedAt: null })
      .select('_id createdAt updatedAt dueDate position priority')
      .lean();
  }

  async listTasks(boardId, filters, cursorTask, limit, sortBy = 'createdAt') {
    const conditions = [{ boardId, deletedAt: null }, ...filters];
    if (cursorTask) {
      conditions.push(getCursorCondition(sortBy, cursorTask));
    }

    const match = { $and: conditions };
    if (sortBy === 'position') {
      return await Task.find(match)
        .sort({ position: 1, _id: 1 })
        .limit(limit + 1)
        .populate(taskPopulations)
        .lean();
    }
    if (sortBy === 'createdAt' || sortBy === 'updatedAt') {
      return await Task.find(match)
        .sort({ [sortBy]: -1, _id: -1 })
        .limit(limit + 1)
        .populate(taskPopulations)
        .lean();
    }

    const pipeline = [{ $match: match }];
    let sort;
    if (sortBy === 'priority') {
      pipeline.push({
        $addFields: {
          _sortPriority: {
            $switch: {
              branches: priorityOrder.map((priority, rank) => ({
                case: { $eq: ['$priority', priority] },
                then: rank,
              })),
              default: priorityOrder.length,
            },
          },
        },
      });
      sort = { _sortPriority: 1, position: 1, _id: 1 };
    } else {
      pipeline.push({
        $addFields: {
          _sortDueDateMissing: {
            $cond: [{ $eq: [{ $ifNull: ['$dueDate', null] }, null] }, 1, 0],
          },
        },
      });
      sort = { _sortDueDateMissing: 1, dueDate: 1, position: 1, _id: 1 };
    }
    pipeline.push({ $sort: sort }, { $limit: limit + 1 });
    pipeline.push({
      $project: {
        ...(sortBy === 'priority' ? { _sortPriority: 0 } : { _sortDueDateMissing: 0 }),
      },
    });
    const tasks = await Task.aggregate(pipeline);
    return await Task.populate(tasks, taskPopulations);
  }

  async getTaskReport(boardId, doneStatusIds, inProgressStatusIds, now, sprintId = null) {
    const match = { boardId, deletedAt: null };
    if (sprintId) match.sprintId = sprintId;

    const doneExpression = { $in: ['$statusId', doneStatusIds] };
    const inProgressExpression = { $in: ['$statusId', inProgressStatusIds] };
    const [report] = await Task.aggregate([
      { $match: match },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                completed: { $sum: { $cond: [doneExpression, 1, 0] } },
                inProgress: { $sum: { $cond: [inProgressExpression, 1, 0] } },
                overdue: {
                  $sum: {
                    $cond: [{
                      $and: [
                        { $not: [doneExpression] },
                        { $ne: [{ $ifNull: ['$dueDate', null] }, null] },
                        { $lt: ['$dueDate', now] },
                      ],
                    }, 1, 0],
                  },
                },
                unassigned: {
                  $sum: {
                    $cond: [{ $eq: [{ $ifNull: ['$assigneeId', null] }, null] }, 1, 0],
                  },
                },
              },
            },
            { $project: { _id: 0 } },
          ],
          statusCounts: [
            { $group: { _id: '$statusId', count: { $sum: 1 } } },
          ],
          priorityCounts: [
            { $group: { _id: '$priority', count: { $sum: 1 } } },
          ],
          issueTypeCounts: [
            { $group: { _id: '$issueType', count: { $sum: 1 } } },
          ],
          assigneeCounts: [
            { $group: { _id: '$assigneeId', count: { $sum: 1 } } },
          ],
        },
      },
    ]);

    const recentlyCompleted = doneStatusIds.length
      ? await Task.find({ ...match, statusId: { $in: doneStatusIds } })
        .sort({ updatedAt: -1, _id: -1 })
        .limit(5)
        .select('ticketKey title statusId updatedAt assigneeId')
        .populate('assigneeId', 'name')
        .lean()
      : [];
    const assigneeIds = (report?.assigneeCounts || [])
      .map(({ _id }) => _id)
      .filter(Boolean);
    const assignees = assigneeIds.length
      ? await User.find({ _id: { $in: assigneeIds } }).select('name').lean()
      : [];
    const assigneeNames = new Map(assignees.map((user) => [user._id.toString(), user.name]));

    return {
      summary: report?.summary[0] || { total: 0, completed: 0, overdue: 0, unassigned: 0 },
      statusCounts: report?.statusCounts || [],
      priorityCounts: report?.priorityCounts || [],
      issueTypeCounts: report?.issueTypeCounts || [],
      assigneeCounts: (report?.assigneeCounts || []).map(({ _id, count }) => ({
        _id: _id ? { _id, name: assigneeNames.get(_id.toString()) || '' } : null,
        count,
      })),
      recentlyCompleted,
    };
  }

  async updateTask(boardId, taskId, updates) {
    return await Task.findOneAndUpdate(
      { _id: taskId, boardId, deletedAt: null },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    )
      .populate('assigneeId', 'name email avatar')
      .populate('reporterId', 'name email avatar')
      .populate('sprintId', 'name status startDate endDate')
      .populate('parentTaskId', 'ticketKey title issueType')
      .lean();
  }

  async reorderTasksInStatus(boardId, taskId, statusId, beforeTaskId) {
    const destinationTasks = await Task.find({
      boardId,
      statusId,
      deletedAt: null,
      _id: { $ne: taskId },
    })
      .sort({ position: 1, _id: 1 })
      .select('_id')
      .lean();
    const orderedIds = destinationTasks.map((task) => task._id);
    if (beforeTaskId) {
      const beforeIndex = orderedIds.findIndex((id) => id.toString() === beforeTaskId.toString());
      if (beforeIndex < 0) return null;
      orderedIds.splice(beforeIndex, 0, taskId);
    } else {
      orderedIds.push(taskId);
    }

    await Task.bulkWrite(orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id, boardId, deletedAt: null },
        update: { $set: { statusId, position: (index + 1) * 1000 } },
      },
    })));
    return await this.findTaskById(taskId);
  }

  async bulkUpdateTasks(boardId, taskIds, updates) {
    await Task.updateMany(
      { boardId, _id: { $in: taskIds }, deletedAt: null },
      { $set: updates },
      { runValidators: true }
    );
    if (updates.statusId) {
      const tasks = await Task.find({ boardId, statusId: updates.statusId, deletedAt: null })
        .sort({ position: 1, _id: 1 })
        .select('_id')
        .lean();
      if (tasks.length) {
        await Task.bulkWrite(tasks.map((task, index) => ({
          updateOne: {
            filter: { _id: task._id, boardId, deletedAt: null },
            update: { $set: { position: (index + 1) * 1000 } },
          },
        })));
      }
    }
    return await Task.find({ boardId, _id: { $in: taskIds }, deletedAt: null })
      .populate('assigneeId', 'name email avatar')
      .populate('reporterId', 'name email avatar')
      .populate('sprintId', 'name status startDate endDate')
      .populate('parentTaskId', 'ticketKey title issueType')
      .lean();
  }

  async addTaskAttachment(boardId, taskId, attachment) {
    return await Task.findOneAndUpdate(
      { _id: taskId, boardId, deletedAt: null },
      { $push: { attachments: attachment } },
      { returnDocument: 'after', runValidators: true }
    )
      .populate('assigneeId', 'name email avatar')
      .populate('reporterId', 'name email avatar')
      .populate('sprintId', 'name status startDate endDate')
      .populate('parentTaskId', 'ticketKey title issueType')
      .lean();
  }

  async removeTaskAttachment(boardId, taskId, fileId) {
    return await Task.findOneAndUpdate(
      { _id: taskId, boardId, deletedAt: null, 'attachments.fileId': fileId },
      { $pull: { attachments: { fileId } } },
      { returnDocument: 'after' }
    )
      .populate('assigneeId', 'name email avatar')
      .populate('reporterId', 'name email avatar')
      .populate('sprintId', 'name status startDate endDate')
      .populate('parentTaskId', 'ticketKey title issueType')
      .lean();
  }

  async softDeleteTask(boardId, taskId, deletedAt) {
    return await Task.findOneAndUpdate(
      { _id: taskId, boardId, deletedAt: null },
      { $set: { deletedAt } },
      { returnDocument: 'after' }
    ).lean();
  }

  async createTaskComment(commentData) {
    const comment = await TaskComment.create(commentData);
    await comment.populate('authorId', 'name email avatar');
    return await comment.populate('mentions', 'name');
  }

  async findTaskComment(taskId, commentId) {
    return await TaskComment.findOne({ _id: commentId, taskId, deletedAt: null }).lean();
  }

  async findCommentCursor(taskId, cursor) {
    return await TaskComment.findOne({ _id: cursor, taskId, deletedAt: null })
      .select('_id createdAt')
      .lean();
  }

  async listTaskComments(taskId, cursorComment, limit) {
    const conditions = [{ taskId, deletedAt: null }];
    if (cursorComment) {
      conditions.push({
        $or: [
          { createdAt: { $lt: cursorComment.createdAt } },
          { createdAt: cursorComment.createdAt, _id: { $lt: cursorComment._id } },
        ],
      });
    }

    return await TaskComment.find({ $and: conditions })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate('authorId', 'name email avatar')
      .populate('mentions', 'name')
      .lean();
  }

  async updateTaskComment(taskId, commentId, updates) {
    return await TaskComment.findOneAndUpdate(
      { _id: commentId, taskId, deletedAt: null },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    )
      .populate('authorId', 'name email avatar')
      .populate('mentions', 'name')
      .lean();
  }

  async softDeleteTaskComment(taskId, commentId, deletedAt) {
    return await TaskComment.findOneAndUpdate(
      { _id: commentId, taskId, deletedAt: null },
      { $set: { deletedAt } },
      { returnDocument: 'after' }
    ).lean();
  }

  async createTaskActivity(activityData) {
    return await TaskActivity.create(activityData);
  }

  async findActivityCursor(taskId, cursor) {
    return await TaskActivity.findOne({ _id: cursor, taskId })
      .select('_id createdAt')
      .lean();
  }

  async listTaskActivity(taskId, cursorActivity, limit) {
    const conditions = [{ taskId }];
    if (cursorActivity) {
      conditions.push({
        $or: [
          { createdAt: { $lt: cursorActivity.createdAt } },
          { createdAt: cursorActivity.createdAt, _id: { $lt: cursorActivity._id } },
        ],
      });
    }

    return await TaskActivity.find({ $and: conditions })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate('actorId', 'name email avatar')
      .lean();
  }
}

module.exports = new TaskRepository();
