const mongoose = require('mongoose');

const whiteboardOperationSchema = new mongoose.Schema({
  whiteboardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Whiteboard',
    required: true,
  },
  operationId: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  elementId: {
    type: String,
    required: true,
    trim: true,
  },
  operationType: {
    type: String,
    required: true,
    enum: ['create', 'update', 'delete', 'restore'],
  },
  elementType: {
    type: String,
    required: true,
    enum: ['freehand', 'highlighter', 'line', 'rectangle', 'ellipse', 'arrow', 'connector', 'text', 'sticky-note', 'image'],
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  before: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },
  after: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  baseElementVersion: {
    type: Number,
    min: 0,
    default: 0,
  },
  resultElementVersion: {
    type: Number,
    min: 1,
    required: true,
  },
  boardVersion: {
    type: Number,
    min: 1,
    required: true,
  },
  undoOf: {
    type: String,
    default: null,
  },
  redoOf: {
    type: String,
    default: null,
  },
  undoneBy: {
    type: String,
    default: null,
  },
  redoneBy: {
    type: String,
    default: null,
  },
}, {
  timestamps: { createdAt: true, updatedAt: false },
});

whiteboardOperationSchema.index({ whiteboardId: 1, operationId: 1 }, { unique: true });
whiteboardOperationSchema.index({ whiteboardId: 1, boardVersion: 1 }, { unique: true });
whiteboardOperationSchema.index({ whiteboardId: 1, userId: 1, createdAt: -1 });

module.exports = mongoose.model('WhiteboardOperation', whiteboardOperationSchema);
