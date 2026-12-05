const mongoose = require('mongoose');

const whiteboardSchema = new mongoose.Schema({
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
    default: 'Study Board',
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  version: {
    type: Number,
    min: 0,
    default: 0,
  },
}, {
  timestamps: true,
});

whiteboardSchema.index({ groupId: 1 }, { unique: true });

module.exports = mongoose.model('Whiteboard', whiteboardSchema);
