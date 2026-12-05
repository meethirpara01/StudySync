const mongoose = require('mongoose');

const whiteboardElementSchema = new mongoose.Schema({
  whiteboardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Whiteboard',
    required: true,
  },
  elementId: {
    type: String,
    required: true,
    trim: true,
  },
  type: {
    type: String,
    required: true,
    enum: ['freehand', 'highlighter', 'line', 'rectangle', 'ellipse', 'arrow', 'connector', 'text', 'sticky-note', 'image'],
  },
  properties: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
    default: {},
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  version: {
    type: Number,
    min: 1,
    default: 1,
  },
  lastOperationId: {
    type: String,
    default: null,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
});

whiteboardElementSchema.index({ whiteboardId: 1, elementId: 1 }, { unique: true });
whiteboardElementSchema.index({ whiteboardId: 1, createdAt: 1 });

module.exports = mongoose.model('WhiteboardElement', whiteboardElementSchema);
