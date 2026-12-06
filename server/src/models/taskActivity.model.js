const mongoose = require('mongoose');

const changeSchema = new mongoose.Schema({
  field: { type: String, required: true, trim: true, maxlength: 40 },
  fromValue: { type: String, default: '', maxlength: 500 },
  toValue: { type: String, default: '', maxlength: 500 },
}, { _id: false });

const taskActivitySchema = new mongoose.Schema({
  taskId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task',
    required: true,
  },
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
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  action: {
    type: String,
    enum: [
      'ticket_created',
      'ticket_updated',
      'ticket_deleted',
      'comment_added',
      'comment_edited',
      'comment_deleted',
      'attachment_added',
      'attachment_removed',
    ],
    required: true,
  },
  changes: { type: [changeSchema], default: [] },
  commentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TaskComment',
    default: null,
  },
}, { timestamps: true });

taskActivitySchema.index({ taskId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('TaskActivity', taskActivitySchema);
