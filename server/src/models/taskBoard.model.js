const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema({
  canViewBoard: { type: Boolean, default: true },
  canCreateTicket: { type: Boolean, default: false },
  canEditOwnTicket: { type: Boolean, default: false },
  canEditAssignedTicket: { type: Boolean, default: false },
  canEditAnyTicket: { type: Boolean, default: false },
  canDeleteOwnTicket: { type: Boolean, default: false },
  canDeleteAnyTicket: { type: Boolean, default: false },
  canAssignTicket: { type: Boolean, default: false },
  canChangePriority: { type: Boolean, default: false },
  canChangeStatus: { type: Boolean, default: false },
  canManageWorkflow: { type: Boolean, default: false },
  canManageSprint: { type: Boolean, default: false },
  canManageBoard: { type: Boolean, default: false },
  canManagePermissions: { type: Boolean, default: false },
  canComment: { type: Boolean, default: false },
  canDeleteOwnComment: { type: Boolean, default: false },
  canDeleteAnyComment: { type: Boolean, default: false },
  canEditOwnComment: { type: Boolean, default: false },
  canEditAnyComment: { type: Boolean, default: false },
  canUploadAttachment: { type: Boolean, default: false },
}, { _id: false });

const workflowStatusSchema = new mongoose.Schema({
  statusId: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 40 },
  position: { type: Number, required: true, min: 0 },
  color: { type: String, default: '#64748b', match: /^#[0-9a-fA-F]{6}$/ },
  wipLimit: { type: Number, default: null, min: 1 },
  isActive: { type: Boolean, default: true },
}, { _id: false });

const memberRoleSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['admin', 'member', 'viewer'], default: 'member' },
}, { _id: false });

const taskBoardSchema = new mongoose.Schema({
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'StudyGroup',
    required: true,
  },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  keyPrefix: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    match: /^[A-Z0-9]{2,10}$/,
  },
  nextTicketNumber: { type: Number, default: 100, min: 0 },
  workflowStatuses: {
    type: [workflowStatusSchema],
    default: () => [
      { statusId: 'backlog', name: 'Backlog', position: 0, color: '#64748b' },
      { statusId: 'todo', name: 'To Do', position: 1, color: '#6b7280' },
      { statusId: 'in_progress', name: 'In Progress', position: 2, color: '#111111' },
      { statusId: 'in_review', name: 'In Review', position: 3, color: '#8b5cf6' },
      { statusId: 'done', name: 'Done', position: 4, color: '#6b7280' },
    ],
  },
  rolePermissions: {
    admin: {
      type: permissionSchema,
      default: () => ({
        canCreateTicket: true,
        canEditOwnTicket: true,
        canEditAssignedTicket: true,
        canEditAnyTicket: true,
        canDeleteOwnTicket: true,
        canAssignTicket: true,
        canChangePriority: true,
        canChangeStatus: true,
        canManageWorkflow: true,
        canManageSprint: true,
        canManageBoard: true,
        canComment: true,
        canDeleteOwnComment: true,
        canEditOwnComment: true,
        canUploadAttachment: true,
      }),
    },
    member: {
      type: permissionSchema,
      default: () => ({
        canCreateTicket: true,
        canEditOwnTicket: true,
        canEditAssignedTicket: true,
        canChangePriority: true,
        canChangeStatus: true,
        canComment: true,
        canDeleteOwnComment: true,
        canEditOwnComment: true,
      }),
    },
    viewer: {
      type: permissionSchema,
      default: () => ({ canViewBoard: true }),
    },
  },
  memberRoles: { type: [memberRoleSchema], default: [] },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, { timestamps: true });

taskBoardSchema.index({ groupId: 1 }, { unique: true });

module.exports = mongoose.model('TaskBoard', taskBoardSchema);
