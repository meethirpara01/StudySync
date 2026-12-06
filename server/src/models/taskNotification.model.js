const mongoose = require('mongoose');

const taskNotificationSchema = new mongoose.Schema({
  boardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TaskBoard',
    required: true,
  },
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    required: true,
  },
  taskId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task',
    required: true,
  },
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  type: {
    type: String,
    enum: ['assigned', 'mentioned', 'status_changed', 'deadline_approaching', 'deadline_missed', 'sprint_added'],
    required: true,
  },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  eventKey: { type: String, required: true, trim: true, maxlength: 255, unique: true },
  readAt: { type: Date, default: null },
}, { timestamps: true });

taskNotificationSchema.index({ recipientId: 1, groupId: 1, readAt: 1, createdAt: -1 });

module.exports = mongoose.model('TaskNotification', taskNotificationSchema);
