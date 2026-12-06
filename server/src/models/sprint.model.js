const mongoose = require('mongoose');

const sprintSchema = new mongoose.Schema({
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
  name: { type: String, required: true, trim: true, maxlength: 100 },
  goal: { type: String, default: '', trim: true, maxlength: 2000 },
  status: {
    type: String,
    enum: ['planned', 'active', 'completed'],
    default: 'planned',
  },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

sprintSchema.index({ boardId: 1, status: 1, deletedAt: 1 });
sprintSchema.index(
  { boardId: 1 },
  { unique: true, partialFilterExpression: { status: 'active', deletedAt: null } }
);

module.exports = mongoose.model('Sprint', sprintSchema);
