const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 255 },
  url: { type: String, required: true, trim: true, maxlength: 2048 },
  fileId: { type: String, required: true, trim: true },
  contentType: { type: String, required: true, trim: true, maxlength: 100 },
  size: { type: Number, required: true, min: 1 },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
}, { _id: false });

const taskSchema = new mongoose.Schema({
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
  ticketNumber: { type: Number, required: true, min: 1 },
  ticketKey: { type: String, required: true, trim: true, uppercase: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: '', maxlength: 20000 },
  issueType: {
    type: String,
    enum: ['task', 'bug', 'story', 'epic', 'subtask'],
    default: 'task',
  },
  statusId: { type: String, required: true, default: 'backlog' },
  priority: {
    type: String,
    enum: ['highest', 'high', 'medium', 'low', 'lowest'],
    default: 'medium',
  },
  assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  labels: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
  dueDate: { type: Date, default: null },
  startDate: { type: Date, default: null },
  estimatedEffort: { type: Number, min: 0, max: 100000, default: null },
  actualEffort: { type: Number, min: 0, max: 100000, default: null },
  sprintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sprint', default: null },
  parentTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
  position: { type: Number, required: true, default: 0 },
  attachments: { type: [attachmentSchema], default: [] },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

taskSchema.index({ boardId: 1, ticketNumber: 1 }, { unique: true });
taskSchema.index({ boardId: 1, ticketKey: 1 }, { unique: true });
taskSchema.index({ boardId: 1, deletedAt: 1, createdAt: -1, _id: -1 });
taskSchema.index({ boardId: 1, statusId: 1, position: 1, _id: 1 });
taskSchema.index({ boardId: 1, parentTaskId: 1, deletedAt: 1 });
taskSchema.index({ groupId: 1, assigneeId: 1, deletedAt: 1 });
taskSchema.index({ sprintId: 1, deletedAt: 1 });

module.exports = mongoose.model('Task', taskSchema);
