const mongoose = require('mongoose');
const studyGroupService = require('./studyGroup.service');
const taskRepository = require('../repositories/task.repository');

const priorities = new Set(['highest', 'high', 'medium', 'low', 'lowest']);
const taskSortOptions = new Set(['position', 'priority', 'dueDate', 'createdAt', 'updatedAt']);
const issueTypes = new Set(['task', 'bug', 'story', 'epic', 'subtask']);
const permissionRoles = ['admin', 'member', 'viewer'];
const editableFields = new Set([
  'title',
  'description',
  'issueType',
  'statusId',
  'priority',
  'assigneeId',
  'labels',
  'dueDate',
  'startDate',
  'estimatedEffort',
  'actualEffort',
  'sprintId',
  'parentTaskId',
]);
const permissionNames = [
  'canViewBoard',
  'canCreateTicket',
  'canEditOwnTicket',
  'canEditAssignedTicket',
  'canEditAnyTicket',
  'canDeleteOwnTicket',
  'canDeleteAnyTicket',
  'canAssignTicket',
  'canChangePriority',
  'canChangeStatus',
  'canManageWorkflow',
  'canManageSprint',
  'canManageBoard',
  'canManagePermissions',
  'canComment',
  'canDeleteOwnComment',
  'canDeleteAnyComment',
  'canEditOwnComment',
  'canEditAnyComment',
  'canUploadAttachment',
];

const defaultRolePermissions = {
  admin: {
    canViewBoard: true,
    canCreateTicket: true,
    canEditOwnTicket: true,
    canEditAssignedTicket: true,
    canEditAnyTicket: true,
    canDeleteOwnTicket: true,
    canDeleteAnyTicket: false,
    canAssignTicket: true,
    canChangePriority: true,
    canChangeStatus: true,
    canManageWorkflow: true,
    canManageSprint: true,
    canManageBoard: true,
    canManagePermissions: false,
    canComment: true,
    canDeleteOwnComment: true,
    canDeleteAnyComment: false,
    canEditOwnComment: true,
    canEditAnyComment: false,
    canUploadAttachment: true,
  },
  member: {
    canViewBoard: true,
    canCreateTicket: true,
    canEditOwnTicket: true,
    canEditAssignedTicket: true,
    canEditAnyTicket: false,
    canDeleteOwnTicket: false,
    canDeleteAnyTicket: false,
    canAssignTicket: false,
    canChangePriority: true,
    canChangeStatus: true,
    canManageWorkflow: false,
    canManageSprint: false,
    canManageBoard: false,
    canManagePermissions: false,
    canComment: true,
    canDeleteOwnComment: true,
    canDeleteAnyComment: false,
    canEditOwnComment: true,
    canEditAnyComment: false,
    canUploadAttachment: false,
  },
  viewer: Object.fromEntries(permissionNames.map((name) => [name, name === 'canViewBoard'])),
};

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getId = (value) => value?._id?.toString() || value?.toString();

const ownerPermissions = Object.fromEntries(permissionNames.map((name) => [name, true]));

const validateObjectId = (value, label) => {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw createError(`Invalid ${label}`, 400);
  }
};

const normalizeDate = (value, label) => {
  if (value === null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw createError(`Invalid ${label}`, 400);
  if (label === 'due date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

const validateEffort = (value, label) => {
  if (value === null || value === '') return null;
  const effort = Number(value);
  if (!Number.isFinite(effort) || effort < 0 || effort > 100000) {
    throw createError(`${label} must be between 0 and 100000`, 400);
  }
  return effort;
};

const normalizeLabels = (labels) => {
  if (!Array.isArray(labels) || labels.length > 20) {
    throw createError('Labels must be an array of at most 20 values', 400);
  }

  const normalized = labels.map((label) => {
    if (typeof label !== 'string' || !label.trim() || label.trim().length > 40) {
      throw createError('Each label must be between 1 and 40 characters', 400);
    }
    return label.trim();
  });
  return [...new Map(normalized.map((label) => [label.toLowerCase(), label])).values()];
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const activityValue = (value) => {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(activityValue).join(', ');
  if (typeof value === 'object') {
    return value.name || value._id?.toString() || JSON.stringify(value);
  }
  return String(value);
};

class TaskService {
  async authorizeGroup(groupId, userId) {
    validateObjectId(groupId, 'study group ID');
    return await studyGroupService.requireMember(groupId, userId);
  }

  async getOrCreateBoard(groupId, userId) {
    const group = await this.authorizeGroup(groupId, userId);
    const ownerId = getId(group.createdBy);
    const keyPrefix = group.name
      .normalize('NFKD')
      .replace(/[^a-z0-9]/gi, '')
      .toUpperCase()
      .slice(0, 8) || 'STUDY';
    const board = await taskRepository.createBoardForGroup(
      group._id,
      ownerId,
      `${group.name} Tasks`,
      keyPrefix.length >= 2 ? keyPrefix : 'STUDY'
    );
    return { group, board };
  }

  getEffectivePermissions(board, group, userId) {
    if (getId(group.createdBy) === getId(userId)) {
      return { role: 'owner', permissions: ownerPermissions };
    }

    const assignment = board.memberRoles?.find((memberRole) => getId(memberRole.userId) === getId(userId));
    const role = assignment?.role || 'member';
    const rolePermissions = board.rolePermissions?.[role] || {};
    const permissions = Object.fromEntries(
      permissionNames.map((name) => [
        name,
        rolePermissions[name] === undefined
          ? defaultRolePermissions[role]?.[name] === true
          : rolePermissions[name] === true,
      ])
    );
    return { role, permissions };
  }

  serializeBoard(board, group, userId) {
    const { role, permissions } = this.getEffectivePermissions(board, group, userId);
    return {
      _id: board._id,
      groupId: board.groupId,
      name: board.name,
      keyPrefix: board.keyPrefix,
      workflowStatuses: board.workflowStatuses,
      role,
      permissions,
      createdAt: board.createdAt,
      updatedAt: board.updatedAt,
    };
  }

  async getBoard(groupId, userId) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const access = this.getEffectivePermissions(board, group, userId);
    if (!access.permissions.canViewBoard) throw createError('You cannot view this task board', 403);
    return this.serializeBoard(board, group, userId);
  }

  async updateBoardProfile(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canManageBoard) throw createError('You cannot manage board settings', 403);
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw createError('Board settings must be an object', 400);
    }

    const unsupportedField = Object.keys(input).find((field) => !['name', 'keyPrefix'].includes(field));
    if (unsupportedField) throw createError(`Unsupported board setting: ${unsupportedField}`, 400);
    const updates = {};
    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120) {
        throw createError('Board name must be between 1 and 120 characters', 400);
      }
      updates.name = input.name.trim();
    }
    if (input.keyPrefix !== undefined) {
      if (typeof input.keyPrefix !== 'string' || !/^[a-z0-9]{2,10}$/i.test(input.keyPrefix.trim())) {
        throw createError('Ticket key prefix must contain 2 to 10 letters or numbers', 400);
      }
      const keyPrefix = input.keyPrefix.trim().toUpperCase();
      if (keyPrefix !== board.keyPrefix) {
        const taskCount = await taskRepository.countTasksForBoard(board._id);
        if (taskCount > 0) {
          throw createError('Ticket key prefix cannot change after tickets have been created', 409);
        }
      }
      updates.keyPrefix = keyPrefix;
    }
    if (Object.keys(updates).length === 0) throw createError('At least one board setting is required', 400);

    const updatedBoard = await taskRepository.updateBoardSettings(board._id, updates);
    if (!updatedBoard) throw createError('Task board not found', 404);
    return this.serializeBoard(updatedBoard, group, userId);
  }

  async updateWorkflowStatuses(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canManageWorkflow) throw createError('You cannot manage workflow columns', 403);
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !Array.isArray(input.workflowStatuses) || input.workflowStatuses.length < 1 ||
      input.workflowStatuses.length > 20) {
      throw createError('Provide between 1 and 20 workflow columns', 400);
    }

    const statusIds = new Set();
    const normalizedStatuses = input.workflowStatuses.map((status, position) => {
      if (!status || typeof status !== 'object' || Array.isArray(status)) {
        throw createError('Invalid workflow column', 400);
      }
      const unsupportedField = Object.keys(status).find(
        (field) => !['statusId', 'name', 'color', 'wipLimit', 'isActive'].includes(field)
      );
      if (unsupportedField) throw createError(`Unsupported workflow field: ${unsupportedField}`, 400);
      if (typeof status.statusId !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(status.statusId)) {
        throw createError('Workflow column IDs must start with a letter and use only lowercase letters, numbers, and underscores', 400);
      }
      if (statusIds.has(status.statusId)) throw createError('Workflow column IDs must be unique', 400);
      statusIds.add(status.statusId);
      if (typeof status.name !== 'string' || !status.name.trim() || status.name.trim().length > 40) {
        throw createError('Workflow column names must be between 1 and 40 characters', 400);
      }
      const color = status.color || '#64748b';
      if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
        throw createError('Workflow column color must be a six-digit hex color', 400);
      }
      if (status.isActive !== undefined && typeof status.isActive !== 'boolean') {
        throw createError('Workflow column active state must be boolean', 400);
      }
      let wipLimit = null;
      if (status.wipLimit !== undefined && status.wipLimit !== null && status.wipLimit !== '') {
        wipLimit = Number(status.wipLimit);
        if (!Number.isInteger(wipLimit) || wipLimit < 1 || wipLimit > 10000) {
          throw createError('Workflow column limits must be between 1 and 10000', 400);
        }
      }
      return {
        statusId: status.statusId,
        name: status.name.trim(),
        color,
        wipLimit,
        isActive: status.isActive !== false,
        position,
      };
    });

    if (!normalizedStatuses.some((status) => status.isActive)) {
      throw createError('At least one workflow column must remain active', 400);
    }
    for (const status of board.workflowStatuses) {
      const replacement = normalizedStatuses.find((item) => item.statusId === status.statusId);
      if ((!replacement || !replacement.isActive) &&
        await taskRepository.countTasksByStatus(board._id, status.statusId) > 0) {
        throw createError(`Move tickets out of "${status.name}" before removing or deactivating it`, 409);
      }
    }

    const updatedBoard = await taskRepository.updateBoardSettings(board._id, {
      workflowStatuses: normalizedStatuses,
    });
    if (!updatedBoard) throw createError('Task board not found', 404);
    return this.serializeBoard(updatedBoard, group, userId);
  }

  async getBoardSettings(groupId, userId) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    if (getId(group.createdBy) !== getId(userId)) {
      throw createError('Only the group owner can manage task permissions', 403);
    }

    return {
      rolePermissions: board.rolePermissions,
      memberRoles: board.memberRoles || [],
    };
  }

  async updateBoardSettings(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    if (getId(group.createdBy) !== getId(userId)) {
      throw createError('Only the group owner can manage task permissions', 403);
    }

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw createError('Board settings must be an object', 400);
    }

    const unsupportedField = Object.keys(input).find(
      (field) => !['rolePermissions', 'memberRoles'].includes(field)
    );
    if (unsupportedField) throw createError(`Unsupported board setting: ${unsupportedField}`, 400);

    const updates = {};
    if (input.rolePermissions !== undefined) {
      if (!input.rolePermissions || typeof input.rolePermissions !== 'object' || Array.isArray(input.rolePermissions)) {
        throw createError('Role permissions must be an object', 400);
      }
      const submittedRoles = Object.keys(input.rolePermissions);
      if (submittedRoles.some((role) => !permissionRoles.includes(role))) {
        throw createError('Invalid task role', 400);
      }

      for (const [role, roleUpdates] of Object.entries(input.rolePermissions)) {
        if (!roleUpdates || typeof roleUpdates !== 'object' || Array.isArray(roleUpdates)) {
          throw createError(`Permissions for ${role} must be an object`, 400);
        }
        for (const [permission, allowed] of Object.entries(roleUpdates)) {
          if (!permissionNames.includes(permission) || typeof allowed !== 'boolean') {
            throw createError(`Invalid ${role} permission`, 400);
          }
          if (permission === 'canManagePermissions' && allowed) {
            throw createError('Only the group owner can manage task permissions', 400);
          }
          updates[`rolePermissions.${role}.${permission}`] = allowed;
        }
      }
    }

    if (input.memberRoles !== undefined) {
      if (!Array.isArray(input.memberRoles) || input.memberRoles.length > group.members.length) {
        throw createError('Member roles must be an array of group members', 400);
      }
      const assignedUsers = new Set();
      const normalizedRoles = input.memberRoles.map((assignment) => {
        if (!assignment || typeof assignment !== 'object' || Array.isArray(assignment)) {
          throw createError('Invalid member role assignment', 400);
        }
        const unknownField = Object.keys(assignment).find(
          (field) => !['userId', 'role'].includes(field)
        );
        if (unknownField) throw createError(`Unsupported member role field: ${unknownField}`, 400);
        validateObjectId(assignment.userId, 'member ID');
        if (!permissionRoles.includes(assignment.role)) throw createError('Invalid member role', 400);
        const memberId = getId(assignment.userId);
        if (memberId === getId(group.createdBy)) {
          throw createError('The group owner has fixed owner permissions', 400);
        }
        if (!group.members.some((member) => getId(member) === memberId)) {
          throw createError('Task roles can only be assigned to current group members', 400);
        }
        if (assignedUsers.has(memberId)) throw createError('Duplicate member role assignment', 400);
        assignedUsers.add(memberId);
        return { userId: assignment.userId, role: assignment.role };
      });
      updates.memberRoles = normalizedRoles;
    }

    if (Object.keys(updates).length === 0) {
      throw createError('At least one board setting is required', 400);
    }

    const updatedBoard = await taskRepository.updateBoardSettings(board._id, updates);
    if (!updatedBoard) throw createError('Task board not found', 404);
    return {
      rolePermissions: updatedBoard.rolePermissions,
      memberRoles: updatedBoard.memberRoles || [],
    };
  }

  async restoreDefaultBoardSettings(groupId, userId) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    if (getId(group.createdBy) !== getId(userId)) {
      throw createError('Only the group owner can manage task permissions', 403);
    }
    const updatedBoard = await taskRepository.updateBoardSettings(board._id, {
      rolePermissions: defaultRolePermissions,
      memberRoles: [],
    });
    if (!updatedBoard) throw createError('Task board not found', 404);
    return {
      rolePermissions: updatedBoard.rolePermissions,
      memberRoles: updatedBoard.memberRoles || [],
    };
  }

  async listSprints(groupId, userId) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canViewBoard) throw createError('You cannot view this task board', 403);
    return await taskRepository.listSprints(board._id);
  }

  normalizeSprintFields(input, existing = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw createError('Sprint data must be an object', 400);
    }
    const allowedFields = new Set(['name', 'goal', 'startDate', 'endDate']);
    const unsupportedField = Object.keys(input).find((field) => !allowedFields.has(field));
    if (unsupportedField) throw createError(`Unsupported sprint field: ${unsupportedField}`, 400);

    const updates = {};
    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100) {
        throw createError('Sprint name must be between 1 and 100 characters', 400);
      }
      updates.name = input.name.trim();
    }
    if (input.goal !== undefined) {
      if (typeof input.goal !== 'string' || input.goal.length > 2000) {
        throw createError('Sprint goal must be 2000 characters or fewer', 400);
      }
      updates.goal = input.goal.trim();
    }
    if (input.startDate !== undefined) updates.startDate = normalizeDate(input.startDate, 'sprint start date');
    if (input.endDate !== undefined) updates.endDate = normalizeDate(input.endDate, 'sprint end date');
    if (Object.keys(updates).length === 0) throw createError('At least one sprint field is required', 400);

    const startDate = updates.startDate === undefined ? existing.startDate : updates.startDate;
    const endDate = updates.endDate === undefined ? existing.endDate : updates.endDate;
    if (startDate && endDate && startDate > endDate) {
      throw createError('Sprint end date must be on or after its start date', 400);
    }
    return updates;
  }

  async getSprintContext(sprintId, userId) {
    validateObjectId(sprintId, 'sprint ID');
    const sprint = await taskRepository.findSprintById(sprintId);
    if (!sprint) throw createError('Sprint not found', 404);
    const { group, board } = await this.getOrCreateBoard(sprint.groupId, userId);
    if (getId(sprint.boardId) !== getId(board._id)) throw createError('Sprint not found', 404);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canManageSprint) throw createError('You cannot manage sprints', 403);
    return { sprint, group, board };
  }

  async createSprint(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canManageSprint) throw createError('You cannot manage sprints', 403);
    const sprintFields = this.normalizeSprintFields(input);
    return await taskRepository.createSprint({
      ...sprintFields,
      boardId: board._id,
      groupId: group._id,
      createdBy: userId,
    });
  }

  async updateSprint(sprintId, userId, input) {
    const { sprint } = await this.getSprintContext(sprintId, userId);
    if (sprint.status === 'completed') throw createError('Completed sprints cannot be edited', 409);
    const updates = this.normalizeSprintFields(input, sprint);
    const updatedSprint = await taskRepository.updateSprint(sprint._id, updates);
    if (!updatedSprint) throw createError('Sprint not found', 404);
    return updatedSprint;
  }

  async startSprint(sprintId, userId) {
    const { sprint, board } = await this.getSprintContext(sprintId, userId);
    if (sprint.status !== 'planned') throw createError('Only planned sprints can be started', 409);
    const activeSprint = await taskRepository.findActiveSprint(board._id);
    if (activeSprint) throw createError('Another sprint is already active', 409);
    try {
      const startedSprint = await taskRepository.updateSprint(sprint._id, {
        status: 'active',
        startDate: sprint.startDate || new Date(),
      });
      if (!startedSprint) throw createError('Sprint not found', 404);
      return startedSprint;
    } catch (error) {
      if (error.code === 11000) throw createError('Another sprint is already active', 409);
      throw error;
    }
  }

  async completeSprint(sprintId, userId) {
    const { sprint } = await this.getSprintContext(sprintId, userId);
    if (sprint.status !== 'active') throw createError('Only active sprints can be completed', 409);
    const completedSprint = await taskRepository.updateSprint(sprint._id, {
      status: 'completed',
      completedAt: new Date(),
    });
    if (!completedSprint) throw createError('Sprint not found', 404);
    return completedSprint;
  }

  async deleteSprint(sprintId, userId) {
    const { sprint } = await this.getSprintContext(sprintId, userId);
    if (sprint.status !== 'planned') throw createError('Only planned sprints can be deleted', 409);
    const taskCount = await taskRepository.countTasksInSprint(sprint._id);
    if (taskCount > 0) {
      throw createError('Remove all tickets from this sprint before deleting it', 409);
    }
    const deletedSprint = await taskRepository.softDeleteSprint(sprint._id, new Date());
    if (!deletedSprint) throw createError('Sprint not found', 404);
    return { success: true, sprintId: getId(sprint._id), groupId: getId(sprint.groupId) };
  }

  async validateSprintAssignment(updates, group, board, permissions) {
    if (!Object.hasOwn(updates, 'sprintId')) return;
    if (!permissions.canManageSprint) throw createError('You cannot assign tickets to sprints', 403);
    if (updates.sprintId === null || updates.sprintId === '') {
      updates.sprintId = null;
      return;
    }

    validateObjectId(updates.sprintId, 'sprint ID');
    const sprint = await taskRepository.findSprintById(updates.sprintId);
    if (!sprint || getId(sprint.boardId) !== getId(board._id) ||
      getId(sprint.groupId) !== getId(group._id) || sprint.status === 'completed') {
      throw createError('Choose a planned or active sprint from this task board', 400);
    }
    updates.sprintId = sprint._id;
  }

  async enforceWipLimit(board, statusId, taskId = null) {
    const status = board.workflowStatuses.find((item) => item.statusId === statusId);
    if (!status?.wipLimit) return;
    const count = await taskRepository.countTasksByStatus(board._id, statusId, taskId);
    if (count >= status.wipLimit) {
      throw createError(`"${status.name}" has reached its work-in-progress limit (${status.wipLimit})`, 409);
    }
  }

  async validateTaskHierarchy(updates, board, existingTask = null) {
    const issueType = updates.issueType || existingTask?.issueType || 'task';
    const rawParentTaskId = Object.hasOwn(updates, 'parentTaskId')
      ? updates.parentTaskId
      : existingTask?.parentTaskId;
    const parentTaskId = rawParentTaskId ? getId(rawParentTaskId) : rawParentTaskId;
    if (issueType === 'subtask' && !parentTaskId) {
      throw createError('Subtasks must belong to a parent ticket', 400);
    }
    if (issueType !== 'subtask' && parentTaskId) {
      if (updates.issueType && !Object.hasOwn(updates, 'parentTaskId')) {
        updates.parentTaskId = null;
        return;
      }
      throw createError('Only subtasks can be linked to a parent ticket', 400);
    }
    if (parentTaskId === null || parentTaskId === '') {
      if (issueType === 'subtask') throw createError('Subtasks must belong to a parent ticket', 400);
      if (Object.hasOwn(updates, 'parentTaskId')) updates.parentTaskId = null;
      return;
    }
    if (!parentTaskId) return;

    validateObjectId(parentTaskId, 'parent ticket ID');
    const parentTask = await taskRepository.findTaskById(parentTaskId);
    if (!parentTask || getId(parentTask.boardId) !== getId(board._id) ||
      parentTask.issueType === 'subtask' ||
      (existingTask && getId(parentTask._id) === getId(existingTask._id))) {
      throw createError('Choose an active parent ticket from this task board', 400);
    }
    updates.parentTaskId = parentTask._id;
  }

  normalizeLimit(value) {
    if (value === undefined) return 50;
    const limit = Number(value);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw createError('Limit must be an integer between 1 and 100', 400);
    }
    return limit;
  }

  buildFilters(query, board, userId) {
    const filters = [];
    if (query.statusId) {
      if (!board.workflowStatuses.some((status) => status.statusId === query.statusId)) {
        throw createError('Invalid workflow status', 400);
      }
      filters.push({ statusId: query.statusId });
    }
    if (query.priority) {
      if (!priorities.has(query.priority)) throw createError('Invalid priority', 400);
      filters.push({ priority: query.priority });
    }
    if (query.issueType) {
      if (!issueTypes.has(query.issueType)) throw createError('Invalid issue type', 400);
      filters.push({ issueType: query.issueType });
    }
    if (query.parentTaskId) {
      validateObjectId(query.parentTaskId, 'parent ticket ID');
      filters.push({ parentTaskId: query.parentTaskId });
    }
    if (query.assigneeId) {
      if (query.assigneeId === 'me') {
        filters.push({ assigneeId: userId });
      } else if (query.assigneeId === 'unassigned') {
        filters.push({ assigneeId: null });
      } else {
        validateObjectId(query.assigneeId, 'assignee ID');
        filters.push({ assigneeId: query.assigneeId });
      }
    }
    if (query.dueDate) {
      const now = new Date();
      const completedStatusIds = board.workflowStatuses
        .filter((status) => status.statusId === 'done')
        .map((status) => status.statusId);
      if (query.dueDate === 'overdue') {
        filters.push({
          dueDate: { $lt: now },
          statusId: { $nin: completedStatusIds },
        });
      } else if (query.dueDate === 'upcoming') {
        filters.push({
          dueDate: { $gte: now, $lte: new Date(now.getTime() + 7 * 86400000) },
          statusId: { $nin: completedStatusIds },
        });
      } else if (query.dueDate === 'none') {
        filters.push({ dueDate: null });
      } else {
        throw createError('Invalid due date filter', 400);
      }
    }
    if (query.reporterId) {
      validateObjectId(query.reporterId, 'reporter ID');
      filters.push({ reporterId: query.reporterId });
    }
    if (query.label) {
      if (typeof query.label !== 'string' || query.label.length > 40) {
        throw createError('Invalid label filter', 400);
      }
      filters.push({ labels: query.label.trim() });
    }
    if (query.q) {
      if (typeof query.q !== 'string' || query.q.trim().length > 100) {
        throw createError('Search must be 100 characters or fewer', 400);
      }
      const expression = new RegExp(escapeRegex(query.q.trim()), 'i');
      filters.push({ $or: [{ ticketKey: expression }, { title: expression }, { description: expression }] });
    }
    return filters;
  }

  async listTasks(groupId, userId, query = {}) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { role, permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canViewBoard) throw createError('You cannot view this task board', 403);
    const limit = this.normalizeLimit(query.limit);
    const sortBy = query.sortBy || 'createdAt';
    if (!taskSortOptions.has(sortBy)) throw createError('Invalid ticket sort order', 400);
    const filters = this.buildFilters(query, board, userId);
    if (query.sprintId === 'none') {
      filters.push({ sprintId: null });
    } else if (query.sprintId) {
      validateObjectId(query.sprintId, 'sprint ID');
      const sprint = await taskRepository.findSprintById(query.sprintId);
      if (!sprint || getId(sprint.boardId) !== getId(board._id)) {
        throw createError('Invalid sprint filter', 400);
      }
      filters.push({ sprintId: sprint._id });
    }
    if (query.backlogOnly === 'true' || query.backlogOnly === true) {
      filters.push({ sprintId: null });
      if (board.workflowStatuses.some((status) => status.statusId === 'backlog' && status.isActive)) {
        filters.push({ statusId: 'backlog' });
      } else {
        const doneStatusIds = board.workflowStatuses
          .filter((status) => status.statusId === 'done')
          .map((status) => status.statusId);
        filters.push({ statusId: { $nin: doneStatusIds } });
      }
    }
    let cursorTask = null;
    if (query.cursor) {
      validateObjectId(query.cursor, 'pagination cursor');
      cursorTask = await taskRepository.findCursorTask(board._id, query.cursor);
      if (!cursorTask) throw createError('Invalid pagination cursor', 400);
    }

    const results = await taskRepository.listTasks(board._id, filters, cursorTask, limit, sortBy);
    const hasMore = results.length > limit;
    const tasks = hasMore ? results.slice(0, limit) : results;
    const statusCounts = query.includeStatusCounts === 'true' || query.includeStatusCounts === true
      ? await taskRepository.getTaskStatusCounts(board._id)
      : undefined;
    return {
      tasks,
      nextCursor: hasMore ? tasks[tasks.length - 1]._id : null,
      ...(statusCounts ? { statusCounts } : {}),
      role,
      permissions,
    };
  }

  async getTaskReport(groupId, userId, query = {}) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canViewBoard) throw createError('You cannot view task reports', 403);

    let sprint = null;
    if (query.sprintId) {
      validateObjectId(query.sprintId, 'sprint ID');
      sprint = await taskRepository.findSprintById(query.sprintId);
      if (!sprint || getId(sprint.boardId) !== getId(board._id)) {
        throw createError('Invalid sprint report filter', 400);
      }
    }

    const doneStatusIds = board.workflowStatuses
      .filter((status) => status.statusId === 'done')
      .map((status) => status.statusId);
    const inProgressStatusIds = board.workflowStatuses
      .filter((status) => status.statusId === 'in_progress')
      .map((status) => status.statusId);
    const report = await taskRepository.getTaskReport(
      board._id,
      doneStatusIds,
      inProgressStatusIds,
      new Date(),
      sprint?._id || null
    );
    const statusCounts = new Map(
      report.statusCounts.map(({ _id, count }) => [String(_id), count])
    );
    const priorityCounts = new Map(
      report.priorityCounts.map(({ _id, count }) => [_id, count])
    );
    const issueTypeCounts = new Map(
      report.issueTypeCounts.map(({ _id, count }) => [_id, count])
    );
    const total = report.summary.total || 0;
    const completed = report.summary.completed || 0;

    return {
      summary: {
        total,
        completed,
        open: total - completed,
        inProgress: report.summary.inProgress || 0,
        overdue: report.summary.overdue || 0,
        unassigned: report.summary.unassigned || 0,
        completionRate: total ? Math.round((completed / total) * 100) : 0,
      },
      statuses: board.workflowStatuses
        .filter((status) => status.isActive)
        .map((status) => ({
          statusId: status.statusId,
          name: status.name,
          color: status.color,
          count: statusCounts.get(status.statusId) || 0,
        })),
      priorities: [...priorities].map((priority) => ({
        name: priority,
        count: priorityCounts.get(priority) || 0,
      })),
      issueTypes: [...issueTypes].map((issueType) => ({
        name: issueType,
        count: issueTypeCounts.get(issueType) || 0,
      })),
      assignees: (report.assigneeCounts || []).map(({ _id, count }) => ({
        name: _id?.name || (_id?._id
          ? `Member ${getId(_id).slice(-6)}`
          : _id ? `Member ${String(_id).slice(-6)}` : 'Unassigned'),
        count,
      })),
      recentlyCompleted: report.recentlyCompleted || [],
      sprint: sprint ? {
        _id: sprint._id,
        name: sprint.name,
        goal: sprint.goal,
        status: sprint.status,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        total: report.summary.total || 0,
        completed: report.summary.completed || 0,
        completionRate: report.summary.total
          ? Math.round((report.summary.completed / report.summary.total) * 100)
          : 0,
      } : null,
    };
  }

  async getTask(taskId, userId) {
    const { task, access } = await this.getAuthorizedTaskContext(taskId, userId);
    return { task, role: access.role, permissions: access.permissions };
  }

  async getAuthorizedTaskContext(taskId, userId) {
    validateObjectId(taskId, 'ticket ID');
    const task = await taskRepository.findTaskById(taskId);
    if (!task) throw createError('Ticket not found', 404);
    const { group, board } = await this.getOrCreateBoard(task.groupId, userId);
    const access = this.getEffectivePermissions(board, group, userId);
    if (!access.permissions.canViewBoard) throw createError('You cannot view this ticket', 403);
    return { task, group, board, access };
  }

  async recordActivity(task, actorId, action, changes = [], commentId = null) {
    return await taskRepository.createTaskActivity({
      taskId: task._id,
      boardId: task.boardId,
      groupId: task.groupId,
      actorId,
      action,
      changes,
      commentId,
    });
  }

  assertAllowedFields(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw createError('Ticket data must be an object', 400);
    }
    const unknownField = Object.keys(input).find((field) => !editableFields.has(field));
    if (unknownField) throw createError(`Unsupported ticket field: ${unknownField}`, 400);
  }

  normalizeTaskFields(input, board, group, permissions, { creating = false } = {}) {
    this.assertAllowedFields(input);
    const updates = {};

    if (input.title !== undefined) {
      if (typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 200) {
        throw createError('Title must be between 1 and 200 characters', 400);
      }
      updates.title = input.title.trim();
    }
    if (input.description !== undefined) {
      if (typeof input.description !== 'string' || input.description.length > 20000) {
        throw createError('Description must be 20000 characters or fewer', 400);
      }
      updates.description = input.description;
    }
    if (input.issueType !== undefined) {
      if (!issueTypes.has(input.issueType)) throw createError('Invalid issue type', 400);
      updates.issueType = input.issueType;
    }
    if (input.statusId !== undefined) {
      const status = board.workflowStatuses.find((item) => item.statusId === input.statusId && item.isActive);
      if (!status) throw createError('Invalid workflow status', 400);
      if (!permissions.canChangeStatus) throw createError('You cannot change ticket status', 403);
      updates.statusId = input.statusId;
    }
    if (input.priority !== undefined) {
      if (!priorities.has(input.priority)) throw createError('Invalid priority', 400);
      if (!permissions.canChangePriority) throw createError('You cannot change ticket priority', 403);
      updates.priority = input.priority;
    }
    if (input.assigneeId !== undefined) {
      if (!permissions.canAssignTicket) throw createError('You cannot assign tickets', 403);
      if (input.assigneeId === null || input.assigneeId === '') {
        updates.assigneeId = null;
      } else {
        validateObjectId(input.assigneeId, 'assignee ID');
        const isGroupMember = group.members?.some((member) => getId(member) === getId(input.assigneeId));
        if (!isGroupMember) throw createError('Assignee must be a member of this study group', 400);
        updates.assigneeId = input.assigneeId;
      }
    }
    if (input.labels !== undefined) updates.labels = normalizeLabels(input.labels);
    if (input.dueDate !== undefined) updates.dueDate = normalizeDate(input.dueDate, 'due date');
    if (input.startDate !== undefined) updates.startDate = normalizeDate(input.startDate, 'start date');
    if (input.estimatedEffort !== undefined) {
      updates.estimatedEffort = validateEffort(input.estimatedEffort, 'Estimated effort');
    }
    if (input.actualEffort !== undefined) {
      updates.actualEffort = validateEffort(input.actualEffort, 'Actual effort');
    }
    if (input.sprintId !== undefined) updates.sprintId = input.sprintId;
    if (input.parentTaskId !== undefined) updates.parentTaskId = input.parentTaskId;

    if (creating) {
      if (!updates.title) throw createError('Title is required', 400);
      if (input.statusId === undefined) {
        updates.statusId = board.workflowStatuses.find((status) => status.isActive)?.statusId;
      }
      if (input.issueType === undefined) updates.issueType = 'task';
      if (input.priority === undefined) updates.priority = 'medium';
      if (input.description === undefined) updates.description = '';
      if (input.labels === undefined) updates.labels = [];
      if (input.dueDate === undefined) updates.dueDate = null;
      if (input.startDate === undefined) updates.startDate = null;
      if (input.estimatedEffort === undefined) updates.estimatedEffort = null;
      if (input.actualEffort === undefined) updates.actualEffort = null;
      if (input.parentTaskId === undefined) updates.parentTaskId = null;
    } else if (Object.keys(updates).length === 0) {
      throw createError('At least one ticket field is required', 400);
    }

    return updates;
  }

  async createTask(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canCreateTicket) throw createError('You cannot create tickets', 403);
    const updates = this.normalizeTaskFields(input, board, group, permissions, { creating: true });
    await this.validateTaskHierarchy(updates, board);
    await this.validateSprintAssignment(updates, group, board, permissions);
    const defaultStatusId = board.workflowStatuses.find((status) => status.isActive)?.statusId;
    if (updates.statusId !== defaultStatusId && !permissions.canChangeStatus) {
      throw createError('You cannot choose this initial status', 403);
    }
    await this.enforceWipLimit(board, updates.statusId);

    const sequence = await taskRepository.incrementTicketNumber(board._id);
    if (!sequence) throw createError('Task board not found', 404);
    const task = await taskRepository.createTask({
      ...updates,
      boardId: board._id,
      groupId: group._id,
      ticketNumber: sequence.nextTicketNumber,
      ticketKey: `${board.keyPrefix}-${sequence.nextTicketNumber}`,
      position: sequence.nextTicketNumber * 1000,
      reporterId: userId,
    });
    await this.recordActivity(task, userId, 'ticket_created');
    return task;
  }

  async updateTask(taskId, userId, input) {
    const { task, group, board, access } = await this.getAuthorizedTaskContext(taskId, userId);
    const { permissions } = access;
    const isReporter = getId(task.reporterId) === getId(userId);
    const isAssignee = getId(task.assigneeId) === getId(userId);
    const onlySprintAssignment = input && Object.keys(input).every((field) => field === 'sprintId');
    if (!permissions.canEditAnyTicket &&
      !(permissions.canEditOwnTicket && isReporter) &&
      !(permissions.canEditAssignedTicket && isAssignee) &&
      !(onlySprintAssignment && permissions.canManageSprint)) {
      throw createError('You cannot edit this ticket', 403);
    }

    const updates = this.normalizeTaskFields(input, board, group, permissions);
    await this.validateTaskHierarchy(updates, board, task);
    await this.validateSprintAssignment(updates, group, board, permissions);
    if (updates.statusId && updates.statusId !== task.statusId) {
      await this.enforceWipLimit(board, updates.statusId, task._id);
    }
    const updatedTask = await taskRepository.updateTask(board._id, task._id, updates);
    if (!updatedTask) throw createError('Ticket not found', 404);
    const changes = Object.entries(updates)
      .map(([field, value]) => ({
        field,
        fromValue: activityValue(task[field]).slice(0, 500),
        toValue: activityValue(value).slice(0, 500),
      }))
      .filter((change) => change.fromValue !== change.toValue);
    if (changes.length) await this.recordActivity(task, userId, 'ticket_updated', changes);
    return updatedTask;
  }

  async moveTask(taskId, userId, input) {
    const { task, board, access } = await this.getAuthorizedTaskContext(taskId, userId);
    if (!access.permissions.canChangeStatus) {
      throw createError('You cannot change ticket status', 403);
    }
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((field) => !['statusId', 'beforeTaskId'].includes(field))) {
      throw createError('Move data must contain a valid workflow status and optional position', 400);
    }
    const status = board.workflowStatuses.find(
      (item) => item.statusId === input.statusId && item.isActive
    );
    if (!status) throw createError('Invalid workflow status', 400);
    if (input.beforeTaskId !== undefined && input.beforeTaskId !== null) {
      validateObjectId(input.beforeTaskId, 'position ticket ID');
      if (getId(input.beforeTaskId) === getId(task._id)) {
        return task;
      }
    }
    if (status.statusId !== task.statusId) {
      await this.enforceWipLimit(board, status.statusId, task._id);
    }
    const updatedTask = await taskRepository.reorderTasksInStatus(
      board._id,
      task._id,
      status.statusId,
      input.beforeTaskId || null
    );
    if (!updatedTask) throw createError('Position ticket is no longer in this workflow column', 409);
    const changes = [];
    if (task.statusId !== updatedTask.statusId) {
      changes.push({
        field: 'statusId',
        fromValue: task.statusId,
        toValue: updatedTask.statusId,
      });
    }
    if (changes.length) await this.recordActivity(task, userId, 'ticket_updated', changes);
    return updatedTask;
  }

  async moveTaskToBacklog(taskId, userId) {
    const { task, board, access } = await this.getAuthorizedTaskContext(taskId, userId);
    if (!access.permissions.canManageSprint) {
      throw createError('You cannot move tickets out of a completed sprint', 403);
    }
    const sprintId = getId(task.sprintId);
    if (!sprintId) throw createError('Ticket is not assigned to a sprint', 409);
    const sprint = await taskRepository.findSprintById(sprintId);
    if (!sprint || getId(sprint.boardId) !== getId(board._id) || sprint.status !== 'completed') {
      throw createError('Only tickets in a completed sprint can be moved to the backlog', 409);
    }

    const backlogStatus = board.workflowStatuses.find(
      (status) => status.statusId === 'backlog' && status.isActive
    );
    const updates = { sprintId: null };
    if (backlogStatus && task.statusId !== backlogStatus.statusId) {
      await this.enforceWipLimit(board, backlogStatus.statusId, task._id);
      updates.statusId = backlogStatus.statusId;
    }
    const updatedTask = await taskRepository.updateTask(board._id, task._id, updates);
    if (!updatedTask) throw createError('Ticket not found', 404);
    const changes = Object.entries(updates)
      .map(([field, value]) => ({
        field,
        fromValue: activityValue(task[field]).slice(0, 500),
        toValue: activityValue(value).slice(0, 500),
      }))
      .filter((change) => change.fromValue !== change.toValue);
    if (changes.length) await this.recordActivity(task, userId, 'ticket_updated', changes);
    return updatedTask;
  }

  async bulkUpdateTasks(groupId, userId, input) {
    const { group, board } = await this.getOrCreateBoard(groupId, userId);
    const { permissions } = this.getEffectivePermissions(board, group, userId);
    if (!permissions.canViewBoard) throw createError('You cannot view this task board', 403);
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw createError('Bulk update data must be an object', 400);
    }
    const allowedFields = new Set(['taskIds', 'statusId', 'sprintId']);
    const unsupportedField = Object.keys(input).find((field) => !allowedFields.has(field));
    if (unsupportedField) throw createError(`Unsupported bulk update field: ${unsupportedField}`, 400);
    if (!Array.isArray(input.taskIds) || input.taskIds.length < 1 || input.taskIds.length > 100) {
      throw createError('Select between 1 and 100 tickets', 400);
    }
    const taskIds = [...new Set(input.taskIds.map((taskId) => {
      validateObjectId(taskId, 'ticket ID');
      return getId(taskId);
    }))];
    if (taskIds.length !== input.taskIds.length) {
      throw createError('Duplicate tickets cannot be bulk updated', 400);
    }
    const requestedUpdates = {};
    if (input.statusId !== undefined) requestedUpdates.statusId = input.statusId;
    if (input.sprintId !== undefined) requestedUpdates.sprintId = input.sprintId;
    if (!Object.keys(requestedUpdates).length) {
      throw createError('Choose a status or sprint update', 400);
    }
    const updates = this.normalizeTaskFields(requestedUpdates, board, group, permissions);
    await this.validateSprintAssignment(updates, group, board, permissions);
    const tasks = await taskRepository.findTasksByIds(board._id, taskIds);
    if (tasks.length !== taskIds.length) {
      throw createError('One or more selected tickets are no longer available', 404);
    }
    if (updates.statusId) {
      const status = board.workflowStatuses.find((item) => item.statusId === updates.statusId);
      if (status?.wipLimit) {
        const currentCount = await taskRepository.countTasksByStatus(board._id, status.statusId);
        const enteringCount = tasks.filter((task) => task.statusId !== status.statusId).length;
        if (currentCount + enteringCount > status.wipLimit) {
          throw createError(`"${status.name}" would exceed its work-in-progress limit (${status.wipLimit})`, 409);
        }
      }
    }
    const updatedTasks = await taskRepository.bulkUpdateTasks(board._id, taskIds, updates);
    const taskById = new Map(tasks.map((task) => [getId(task._id), task]));
    const changed = [];
    for (const updatedTask of updatedTasks) {
      const originalTask = taskById.get(getId(updatedTask._id));
      const changes = Object.entries(updates)
        .map(([field, value]) => ({
          field,
          fromValue: activityValue(originalTask[field]).slice(0, 500),
          toValue: activityValue(value).slice(0, 500),
        }))
        .filter((change) => change.fromValue !== change.toValue);
      if (changes.length) {
        await this.recordActivity(originalTask, userId, 'ticket_updated', changes);
        changed.push({
          task: updatedTask,
          previousStatusId: originalTask.statusId,
          previousSprintId: getId(originalTask.sprintId),
        });
      }
    }
    return { tasks: updatedTasks, changed };
  }

  async deleteTask(taskId, userId) {
    const { task, board, access } = await this.getAuthorizedTaskContext(taskId, userId);
    const { permissions } = access;
    const isReporter = getId(task.reporterId) === getId(userId);
    if (!permissions.canDeleteAnyTicket && !(permissions.canDeleteOwnTicket && isReporter)) {
      throw createError('You cannot delete this ticket', 403);
    }
    if (await taskRepository.countSubtasks(task._id) > 0) {
      throw createError('Move or delete its subtasks before deleting this ticket', 409);
    }

    const deletedTask = await taskRepository.softDeleteTask(board._id, task._id, new Date());
    if (!deletedTask) throw createError('Ticket not found', 404);
    await this.recordActivity(task, userId, 'ticket_deleted');
    return {
      success: true,
      taskId: getId(task._id),
      groupId: getId(task.groupId),
      parentTaskId: getId(task.parentTaskId) || null,
    };
  }

  async listTaskComments(taskId, userId, query = {}) {
    const { task, access } = await this.getAuthorizedTaskContext(taskId, userId);
    const limit = this.normalizeLimit(query.limit);
    let cursorComment = null;
    if (query.cursor) {
      validateObjectId(query.cursor, 'comment cursor');
      cursorComment = await taskRepository.findCommentCursor(task._id, query.cursor);
      if (!cursorComment) throw createError('Invalid comment cursor', 400);
    }

    const result = await taskRepository.listTaskComments(task._id, cursorComment, limit);
    const hasMore = result.length > limit;
    const comments = hasMore ? result.slice(0, limit) : result;
    return {
      comments,
      nextCursor: hasMore ? comments[comments.length - 1]._id : null,
      permissions: access.permissions,
    };
  }

  async createTaskComment(taskId, userId, input) {
    const { task, group, access } = await this.getAuthorizedTaskContext(taskId, userId);
    if (!access.permissions.canComment) throw createError('You cannot comment on this ticket', 403);
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((field) => !['body', 'mentions'].includes(field))) {
      throw createError('Comment data contains unsupported fields', 400);
    }
    if (!input || typeof input.body !== 'string' || !input.body.trim() || input.body.trim().length > 5000) {
      throw createError('Comment must be between 1 and 5000 characters', 400);
    }
    const mentions = input.mentions === undefined ? [] : input.mentions;
    if (!Array.isArray(mentions) || mentions.length > 50) {
      throw createError('Mentions must be a list of up to 50 group members', 400);
    }
    const mentionIds = [...new Set(mentions.map((mentionId) => {
      validateObjectId(mentionId, 'mentioned member ID');
      return getId(mentionId);
    }))];
    const memberIds = new Set((group.members || []).map(getId));
    if (mentionIds.some((mentionId) => !memberIds.has(mentionId))) {
      throw createError('Mentions must be members of this study group', 400);
    }

    const comment = await taskRepository.createTaskComment({
      taskId: task._id,
      boardId: task.boardId,
      groupId: task.groupId,
      authorId: userId,
      body: input.body.trim(),
      mentions: mentionIds,
    });
    await this.recordActivity(task, userId, 'comment_added', [], comment._id);
    return comment;
  }

  async updateTaskComment(taskId, commentId, userId, input) {
    const { task, group, access } = await this.getAuthorizedTaskContext(taskId, userId);
    validateObjectId(commentId, 'comment ID');
    const comment = await taskRepository.findTaskComment(task._id, commentId);
    if (!comment) throw createError('Comment not found', 404);
    const isAuthor = getId(comment.authorId) === getId(userId);
    if (!access.permissions.canEditAnyComment &&
      !(access.permissions.canEditOwnComment && isAuthor)) {
      throw createError('You cannot edit this comment', 403);
    }
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((field) => !['body', 'mentions'].includes(field))) {
      throw createError('Comment data contains unsupported fields', 400);
    }
    if (typeof input.body !== 'string' || !input.body.trim() || input.body.trim().length > 5000) {
      throw createError('Comment must be between 1 and 5000 characters', 400);
    }
    const mentions = input.mentions === undefined ? comment.mentions || [] : input.mentions;
    if (!Array.isArray(mentions) || mentions.length > 50) {
      throw createError('Mentions must be a list of up to 50 group members', 400);
    }
    const mentionIds = [...new Set(mentions.map((mentionId) => {
      validateObjectId(mentionId, 'mentioned member ID');
      return getId(mentionId);
    }))];
    const memberIds = new Set((group.members || []).map(getId));
    if (mentionIds.some((mentionId) => !memberIds.has(mentionId))) {
      throw createError('Mentions must be members of this study group', 400);
    }
    const updatedComment = await taskRepository.updateTaskComment(task._id, comment._id, {
      body: input.body.trim(),
      mentions: mentionIds,
    });
    if (!updatedComment) throw createError('Comment not found', 404);
    await this.recordActivity(task, userId, 'comment_edited', [], comment._id);
    return updatedComment;
  }

  async deleteTaskComment(taskId, commentId, userId) {
    const { task, access } = await this.getAuthorizedTaskContext(taskId, userId);
    validateObjectId(commentId, 'comment ID');
    const comment = await taskRepository.findTaskComment(task._id, commentId);
    if (!comment) throw createError('Comment not found', 404);
    const isAuthor = getId(comment.authorId) === getId(userId);
    if (!access.permissions.canDeleteAnyComment &&
      !(access.permissions.canDeleteOwnComment && isAuthor)) {
      throw createError('You cannot delete this comment', 403);
    }

    const deletedComment = await taskRepository.softDeleteTaskComment(
      task._id,
      comment._id,
      new Date()
    );
    if (!deletedComment) throw createError('Comment not found', 404);
    await this.recordActivity(task, userId, 'comment_deleted', [], comment._id);
    return {
      success: true,
      taskId: getId(task._id),
      commentId: getId(comment._id),
      groupId: getId(task.groupId),
    };
  }

  async listTaskActivity(taskId, userId, query = {}) {
    const { task } = await this.getAuthorizedTaskContext(taskId, userId);
    const limit = this.normalizeLimit(query.limit);
    let cursorActivity = null;
    if (query.cursor) {
      validateObjectId(query.cursor, 'activity cursor');
      cursorActivity = await taskRepository.findActivityCursor(task._id, query.cursor);
      if (!cursorActivity) throw createError('Invalid activity cursor', 400);
    }

    const result = await taskRepository.listTaskActivity(task._id, cursorActivity, limit);
    const hasMore = result.length > limit;
    const activities = hasMore ? result.slice(0, limit) : result;
    return {
      activities,
      nextCursor: hasMore ? activities[activities.length - 1]._id : null,
    };
  }
}

module.exports = new TaskService();
