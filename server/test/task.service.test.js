const assert = require('node:assert/strict');
const { afterEach, beforeEach, test } = require('node:test');
const studyGroupService = require('../src/services/studyGroup.service');
const taskRepository = require('../src/repositories/task.repository');
const taskService = require('../src/services/task.service');
const TaskBoard = require('../src/models/taskBoard.model');
const Task = require('../src/models/task.model');
const TaskComment = require('../src/models/taskComment.model');
const TaskActivity = require('../src/models/taskActivity.model');
const Sprint = require('../src/models/sprint.model');

const groupId = '64b000000000000000000001';
const ownerId = '64b000000000000000000002';
const memberId = '64b000000000000000000003';
const viewerId = '64b000000000000000000004';
const boardId = '64b000000000000000000005';
const taskId = '64b000000000000000000006';
const sprintId = '64b000000000000000000011';

const originalRequireMember = studyGroupService.requireMember;
const repositoryMethods = [
  'createBoardForGroup',
  'updateBoardSettings',
  'listSprints',
  'findSprintById',
  'findActiveSprint',
  'countTasksInSprint',
  'countTasksForBoard',
  'countTasksByStatus',
  'countSubtasks',
  'createSprint',
  'updateSprint',
  'softDeleteSprint',
  'incrementTicketNumber',
  'createTask',
  'findTaskById',
  'findTasksByIds',
  'findCursorTask',
  'listTasks',
  'getTaskReport',
  'updateTask',
  'reorderTasksInStatus',
  'bulkUpdateTasks',
  'softDeleteTask',
  'createTaskComment',
  'findTaskComment',
  'findCommentCursor',
  'listTaskComments',
  'softDeleteTaskComment',
  'updateTaskComment',
  'createTaskActivity',
  'findActivityCursor',
  'listTaskActivity',
];
const originalRepositoryMethods = Object.fromEntries(
  repositoryMethods.map((method) => [method, taskRepository[method]])
);

let board;
let group;
let nextNumber;
let createdTasks;
let existingTask;
let deletedTask;
let createdComments;
let createdActivities;
let existingComment;
let boardSettingsUpdate;
let sprint;
let activeSprint;
let sprintTaskCount;
let capturedTaskFilters;
let capturedSortBy;
let capturedTaskReport;
let capturedReorder;
let statusTaskCount;

beforeEach(() => {
  board = {
    _id: boardId,
    groupId,
    name: 'Study Group Tasks',
    keyPrefix: 'STUDY',
    workflowStatuses: [
      { statusId: 'backlog', name: 'Backlog', isActive: true },
      { statusId: 'todo', name: 'To Do', isActive: true },
      { statusId: 'done', name: 'Done', color: '#22c55e', isActive: true },
    ],
    memberRoles: [],
    rolePermissions: {
      member: {
        canViewBoard: true,
        canCreateTicket: true,
        canEditOwnTicket: true,
        canEditAssignedTicket: true,
        canChangePriority: true,
        canChangeStatus: true,
        canComment: true,
        canDeleteOwnComment: true,
      },
      viewer: { canViewBoard: true },
    },
  };
  group = {
    _id: groupId,
    name: 'Study Group',
    createdBy: ownerId,
    members: [ownerId, memberId, viewerId],
  };
  nextNumber = 100;
  createdTasks = [];
  existingTask = {
    _id: taskId,
    boardId,
    groupId,
    reporterId: memberId,
    assigneeId: null,
    title: 'Review Biology',
    statusId: 'backlog',
  };
  deletedTask = null;
  createdComments = [];
  createdActivities = [];
  existingComment = {
    _id: '64b000000000000000000008',
    taskId,
    authorId: memberId,
    body: 'Please review this.',
    mentions: [],
  };
  boardSettingsUpdate = null;
  sprint = {
    _id: sprintId,
    boardId,
    groupId,
    name: 'Sprint One',
    goal: '',
    status: 'planned',
    startDate: null,
    endDate: null,
  };
  activeSprint = null;
  sprintTaskCount = 0;
  statusTaskCount = 0;
  capturedReorder = null;
  capturedTaskFilters = [];
  capturedSortBy = null;
  capturedTaskReport = null;

  studyGroupService.requireMember = async (requestedGroupId, userId) => {
    if (requestedGroupId !== groupId || !group.members.includes(userId)) {
      const error = new Error('You do not have access to this study group');
      error.statusCode = 403;
      throw error;
    }
    return group;
  };
  taskRepository.createBoardForGroup = async () => board;
  taskRepository.updateBoardSettings = async (_boardId, updates) => {
    boardSettingsUpdate = updates;
    return {
      ...board,
      ...updates,
      workflowStatuses: updates.workflowStatuses || board.workflowStatuses,
      memberRoles: updates.memberRoles || board.memberRoles,
    };
  };
  taskRepository.listSprints = async () => [sprint];
  taskRepository.findSprintById = async (id) => (id === sprintId ? sprint : null);
  taskRepository.findActiveSprint = async () => activeSprint;
  taskRepository.countTasksForBoard = async () => 0;
  taskRepository.countTasksByStatus = async () => statusTaskCount;
  taskRepository.countSubtasks = async () => 0;
  taskRepository.listTasks = async (_boardId, filters, _cursor, _limit, sortBy) => {
    capturedTaskFilters = filters;
    capturedSortBy = sortBy;
    return [];
  };
  taskRepository.getTaskReport = async (...args) => {
    capturedTaskReport = args;
    return {
      summary: { total: 3, completed: 1, overdue: 1, unassigned: 1 },
      statusCounts: [
        { _id: 'backlog', count: 1 },
        { _id: 'done', count: 1 },
      ],
      priorityCounts: [{ _id: 'high', count: 2 }],
      issueTypeCounts: [{ _id: 'bug', count: 1 }],
    };
  };
  taskRepository.countTasksInSprint = async () => sprintTaskCount;
  taskRepository.createSprint = async (data) => ({ ...data, _id: sprintId, status: 'planned' });
  taskRepository.updateSprint = async (_id, updates) => {
    sprint = { ...sprint, ...updates };
    return sprint;
  };
  taskRepository.softDeleteSprint = async (_id, deletedAt) => ({ ...sprint, deletedAt });
  taskRepository.incrementTicketNumber = async () => ({
    ...board,
    nextTicketNumber: ++nextNumber,
  });
  taskRepository.updateTaskComment = async (_id, commentId, updates) => ({
    ...existingComment,
    ...updates,
    _id: commentId,
    updatedAt: new Date(),
  });
  taskRepository.createTask = async (task) => {
    createdTasks.push(task);
    return task;
  };
  taskRepository.createTaskActivity = async (activity) => {
    createdActivities.push(activity);
    return activity;
  };
  taskRepository.createTaskComment = async (comment) => {
    const createdComment = { ...comment, _id: '64b000000000000000000009' };
    createdComments.push(createdComment);
    return createdComment;
  };
  taskRepository.findTaskComment = async (_id, commentId) =>
    commentId === existingComment._id ? existingComment : null;
  taskRepository.softDeleteTaskComment = async (_id, commentId, deletedAt) => ({
    ...existingComment,
    _id: commentId,
    deletedAt,
  });
  taskRepository.findTaskById = async (id) => (id === taskId ? existingTask : null);
  taskRepository.findTasksByIds = async (_boardId, ids) =>
    ids.includes(taskId) ? [existingTask] : [];
  taskRepository.updateTask = async (_boardId, id, updates) =>
    id === taskId ? { ...existingTask, ...updates } : null;
  taskRepository.reorderTasksInStatus = async (_boardId, id, statusId, beforeTaskId) => {
    capturedReorder = { id, statusId, beforeTaskId };
    return { ...existingTask, statusId, position: 1000 };
  };
  taskRepository.bulkUpdateTasks = async (_boardId, ids, updates) => ids.includes(taskId)
    ? [{ ...existingTask, ...updates }]
    : [];
  taskRepository.softDeleteTask = async (_boardId, id, deletedAt) => {
    deletedTask = { id, deletedAt };
    return deletedTask;
  };
});

afterEach(() => {
  studyGroupService.requireMember = originalRequireMember;
  repositoryMethods.forEach((method) => {
    taskRepository[method] = originalRepositoryMethods[method];
  });
});

test('group owner can restore default role permissions and remove custom member roles', async () => {
  const result = await taskService.restoreDefaultBoardSettings(groupId, ownerId);
  assert.deepEqual(boardSettingsUpdate.memberRoles, []);
  assert.equal(result.rolePermissions.member.canCreateTicket, true);
  assert.equal(result.rolePermissions.member.canEditOwnComment, true);
  await assert.rejects(
    taskService.restoreDefaultBoardSettings(groupId, memberId),
    (error) => error.statusCode === 403
  );
});

test('creates a ticket with a server-generated reporter and unique board key', async () => {
  const task = await taskService.createTask(groupId, memberId, {
    title: '  Review Biology  ',
    priority: 'high',
  });

  assert.equal(task.ticketKey, 'STUDY-101');
  assert.equal(task.reporterId, memberId);
  assert.equal(task.title, 'Review Biology');
  assert.equal(task.statusId, 'backlog');
  assert.equal(createdTasks.length, 1);
  assert.equal(createdActivities[0].action, 'ticket_created');
});

test('validates comment mentions against current group members and supports editing own comments', async () => {
  const mentioned = await taskService.createTaskComment(taskId, memberId, {
    body: 'Please review this.',
    mentions: [ownerId],
  });
  assert.deepEqual(mentioned.mentions, [ownerId]);

  await assert.rejects(
    taskService.createTaskComment(taskId, memberId, {
      body: 'Invalid mention',
      mentions: ['64b000000000000000000099'],
    }),
    (error) => error.statusCode === 400
  );

  const edited = await taskService.updateTaskComment(taskId, existingComment._id, memberId, {
    body: 'Updated comment',
    mentions: [viewerId],
  });
  assert.equal(edited.body, 'Updated comment');
  assert.deepEqual(edited.mentions, [viewerId]);
  assert.equal(createdActivities.at(-1).action, 'comment_edited');

  await assert.rejects(
    taskService.updateTaskComment(taskId, existingComment._id, viewerId, { body: 'Not yours' }),
    (error) => error.statusCode === 403
  );
});

test('rejects users who are not group members before creating a board or ticket', async () => {
  await assert.rejects(
    taskService.createTask(groupId, '64b000000000000000000007', { title: 'Private task' }),
    (error) => error.statusCode === 403
  );
  assert.equal(createdTasks.length, 0);
});

test('does not trust reporter IDs supplied by the client', async () => {
  await assert.rejects(
    taskService.createTask(groupId, memberId, {
      title: 'Spoofed ticket',
      reporterId: ownerId,
    }),
    (error) => error.statusCode === 400
  );
  assert.equal(createdTasks.length, 0);
});

test('viewers can read a board but cannot create or edit tickets', async () => {
  board.memberRoles = [{ userId: viewerId, role: 'viewer' }];

  const result = await taskService.getBoard(groupId, viewerId);
  assert.equal(result.role, 'viewer');
  assert.equal(result.permissions.canViewBoard, true);

  await assert.rejects(
    taskService.createTask(groupId, viewerId, { title: 'Not allowed' }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    taskService.updateTask(taskId, viewerId, { title: 'Not allowed' }),
    (error) => error.statusCode === 403
  );
});

test('members cannot delete tickets without delete permission', async () => {
  await assert.rejects(
    taskService.deleteTask(taskId, memberId),
    (error) => error.statusCode === 403
  );
  assert.equal(deletedTask, null);
});

test('group owner can soft-delete tickets', async () => {
  const result = await taskService.deleteTask(taskId, ownerId);
  assert.equal(result.success, true);
  assert.equal(deletedTask.id, taskId);
  assert.ok(deletedTask.deletedAt instanceof Date);
});

test('members can create comments and activity records use the authenticated author', async () => {
  const comment = await taskService.createTaskComment(taskId, memberId, { body: '  Looks good.  ' });

  assert.equal(comment.authorId, memberId);
  assert.equal(comment.body, 'Looks good.');
  assert.equal(createdComments.length, 1);
  assert.equal(createdActivities[0].action, 'comment_added');
  assert.equal(createdActivities[0].actorId, memberId);
});

test('ticket updates record only changed fields in the activity stream', async () => {
  await taskService.updateTask(taskId, memberId, { title: 'Updated Biology review' });

  assert.equal(createdActivities[0].action, 'ticket_updated');
  assert.deepEqual(createdActivities[0].changes, [{
    field: 'title',
    fromValue: 'Review Biology',
    toValue: 'Updated Biology review',
  }]);
});

test('rejects empty or oversized comments', async () => {
  await assert.rejects(
    taskService.createTaskComment(taskId, memberId, { body: '  ' }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    taskService.createTaskComment(taskId, memberId, { body: 'x'.repeat(5001) }),
    (error) => error.statusCode === 400
  );
  assert.equal(createdComments.length, 0);
});

test('viewers cannot create comments', async () => {
  board.memberRoles = [{ userId: viewerId, role: 'viewer' }];

  await assert.rejects(
    taskService.createTaskComment(taskId, viewerId, { body: 'Not allowed' }),
    (error) => error.statusCode === 403
  );
  assert.equal(createdComments.length, 0);
});

test('members can delete their own comments and the activity is retained', async () => {
  const result = await taskService.deleteTaskComment(taskId, existingComment._id, memberId);

  assert.equal(result.success, true);
  assert.equal(createdActivities[0].action, 'comment_deleted');
  assert.equal(createdActivities[0].commentId, existingComment._id);
});

test('members cannot delete another member’s comment', async () => {
  await assert.rejects(
    taskService.deleteTaskComment(taskId, existingComment._id, viewerId),
    (error) => error.statusCode === 403
  );
});

test('only the group owner can read and update task permission settings', async () => {
  await assert.rejects(
    taskService.getBoardSettings(groupId, memberId),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    taskService.updateBoardSettings(groupId, memberId, {
      memberRoles: [{ userId: viewerId, role: 'member' }],
    }),
    (error) => error.statusCode === 403
  );
  assert.equal(boardSettingsUpdate, null);
});

test('board managers can update the board profile and workflow columns safely', async () => {
  const updatedBoard = await taskService.updateBoardProfile(groupId, ownerId, {
    name: 'Course Project',
    keyPrefix: 'COURSE',
  });
  assert.equal(updatedBoard.name, 'Course Project');
  assert.equal(updatedBoard.keyPrefix, 'COURSE');

  const workflow = [
    { statusId: 'backlog', name: 'Queued', color: '#64748b', isActive: true },
    { statusId: 'doing', name: 'Doing', color: '#388250', isActive: true },
  ];
  const updatedWorkflow = await taskService.updateWorkflowStatuses(groupId, ownerId, {
    workflowStatuses: workflow,
  });
  assert.deepEqual(updatedWorkflow.workflowStatuses.map((status) => status.statusId), [
    'backlog',
    'doing',
  ]);
  assert.deepEqual(boardSettingsUpdate.workflowStatuses.map((status) => status.position), [0, 1]);

  taskRepository.countTasksByStatus = async () => 2;
  await assert.rejects(
    taskService.updateWorkflowStatuses(groupId, ownerId, { workflowStatuses: [workflow[1]] }),
    (error) => error.statusCode === 409
  );
  await assert.rejects(
    taskService.updateWorkflowStatuses(groupId, ownerId, {
      workflowStatuses: [{ ...workflow[0], statusId: 'Bad ID' }],
    }),
    (error) => error.statusCode === 400
  );
});

test('owner can update role permissions and assign roles to group members', async () => {
  const result = await taskService.updateBoardSettings(groupId, ownerId, {
    rolePermissions: { member: { canCreateTicket: false } },
    memberRoles: [{ userId: viewerId, role: 'viewer' }],
  });

  assert.equal(boardSettingsUpdate['rolePermissions.member.canCreateTicket'], false);
  assert.equal(result.memberRoles[0].role, 'viewer');
});

test('rejects role assignment to users outside the group or to the group owner', async () => {
  await assert.rejects(
    taskService.updateBoardSettings(groupId, ownerId, {
      memberRoles: [{ userId: '64b000000000000000000010', role: 'viewer' }],
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    taskService.updateBoardSettings(groupId, ownerId, {
      memberRoles: [{ userId: ownerId, role: 'admin' }],
    }),
    (error) => error.statusCode === 400
  );
});

test('does not allow board roles to grant permission-management authority', async () => {
  await assert.rejects(
    taskService.updateBoardSettings(groupId, ownerId, {
      rolePermissions: { admin: { canManagePermissions: true } },
    }),
    (error) => error.statusCode === 400
  );
});

test('only users with sprint-management permission can create sprints', async () => {
  await assert.rejects(
    taskService.createSprint(groupId, memberId, { name: 'Planned work' }),
    (error) => error.statusCode === 403
  );
  const created = await taskService.createSprint(groupId, ownerId, { name: '  Sprint One  ' });
  assert.equal(created.name, 'Sprint One');
  assert.equal(created.status, 'planned');
});

test('rejects sprint date ranges where the end precedes the start', async () => {
  await assert.rejects(
    taskService.createSprint(groupId, ownerId, {
      name: 'Invalid dates',
      startDate: '2026-12-10',
      endDate: '2026-12-09',
    }),
    (error) => error.statusCode === 400
  );
});

test('prevents starting a second active sprint and allows planned-to-active transitions', async () => {
  activeSprint = { _id: '64b000000000000000000012', status: 'active' };
  await assert.rejects(
    taskService.startSprint(sprintId, ownerId),
    (error) => error.statusCode === 409
  );

  activeSprint = null;
  const started = await taskService.startSprint(sprintId, ownerId);
  assert.equal(started.status, 'active');
  assert.ok(started.startDate instanceof Date);
});

test('only active sprints can be completed', async () => {
  await assert.rejects(
    taskService.completeSprint(sprintId, ownerId),
    (error) => error.statusCode === 409
  );
  sprint.status = 'active';
  const completed = await taskService.completeSprint(sprintId, ownerId);
  assert.equal(completed.status, 'completed');
  assert.ok(completed.completedAt instanceof Date);
});

test('prevents deleting sprints that still have tickets', async () => {
  sprintTaskCount = 1;
  await assert.rejects(
    taskService.deleteSprint(sprintId, ownerId),
    (error) => error.statusCode === 409
  );
});

test('only sprint managers can assign tickets, and completed sprints cannot receive tickets', async () => {
  await assert.rejects(
    taskService.updateTask(taskId, memberId, { sprintId }),
    (error) => error.statusCode === 403
  );

  sprint.status = 'completed';
  await assert.rejects(
    taskService.updateTask(taskId, ownerId, { sprintId }),
    (error) => error.statusCode === 400
  );
  sprint.status = 'planned';
  const updatedTask = await taskService.updateTask(taskId, ownerId, { sprintId });
  assert.equal(updatedTask.sprintId, sprintId);
});

test('moves incomplete tickets from completed sprints into the visible backlog', async () => {
  existingTask.statusId = 'todo';
  existingTask.sprintId = sprintId;
  sprint.status = 'completed';

  const updatedTask = await taskService.moveTaskToBacklog(taskId, ownerId);
  assert.equal(updatedTask.statusId, 'backlog');
  assert.equal(updatedTask.sprintId, null);
  assert.deepEqual(createdActivities[0].changes.map((change) => change.field), [
    'sprintId',
    'statusId',
  ]);
  await assert.rejects(
    taskService.moveTaskToBacklog(taskId, memberId),
    (error) => error.statusCode === 403
  );
});

test('filters tickets by sprint and unassigned status without crossing board boundaries', async () => {
  await taskService.listTasks(groupId, ownerId, { sprintId });
  assert.ok(capturedTaskFilters.some((filter) => filter.sprintId === sprintId));

  await taskService.listTasks(groupId, ownerId, { assigneeId: 'unassigned', sprintId: 'none' });
  assert.ok(capturedTaskFilters.some((filter) => filter.assigneeId === null));
  assert.ok(capturedTaskFilters.some((filter) => filter.sprintId === null));

  sprint.boardId = '64b000000000000000000012';
  await assert.rejects(
    taskService.listTasks(groupId, ownerId, { sprintId }),
    (error) => error.statusCode === 400
  );
});

test('supports current-user, reporter, and due-date ticket filters', async () => {
  await taskService.listTasks(groupId, memberId, {
    assigneeId: 'me',
    reporterId: ownerId,
    dueDate: 'overdue',
  });
  assert.ok(capturedTaskFilters.some((filter) => filter.assigneeId === memberId));
  assert.ok(capturedTaskFilters.some((filter) => filter.reporterId === ownerId));
  assert.ok(capturedTaskFilters.some((filter) => filter.dueDate?.$lt instanceof Date));
});

test('applies due-date filters when no assignee filter is selected', async () => {
  await taskService.listTasks(groupId, memberId, { dueDate: 'overdue' });

  assert.ok(capturedTaskFilters.some((filter) => filter.dueDate?.$lt instanceof Date));
});

test('validates and passes server-side ticket sorting to the repository', async () => {
  await taskService.listTasks(groupId, memberId, { sortBy: 'priority' });
  assert.equal(capturedSortBy, 'priority');

  await assert.rejects(
    taskService.listTasks(groupId, memberId, { sortBy: 'unknown' }),
    (error) => error.statusCode === 400
  );
});

test('limits the backlog view to unsprinted backlog tickets when that status exists', async () => {
  await taskService.listTasks(groupId, memberId, { backlogOnly: true });
  assert.ok(capturedTaskFilters.some((filter) => filter.statusId === 'backlog'));
  assert.ok(capturedTaskFilters.some((filter) => filter.sprintId === null));

  board.workflowStatuses.find((status) => status.statusId === 'backlog').isActive = false;
  await taskService.listTasks(groupId, memberId, { backlogOnly: true });
  assert.ok(capturedTaskFilters.some((filter) => filter.statusId?.$nin?.includes('done')));
});

test('moves tickets with persisted status and ordering through the authorized move service', async () => {
  const updated = await taskService.moveTask(taskId, memberId, {
    statusId: 'todo',
    beforeTaskId: sprintId,
  });
  assert.equal(updated.statusId, 'todo');
  assert.deepEqual(capturedReorder, {
    id: taskId,
    statusId: 'todo',
    beforeTaskId: sprintId,
  });
  assert.equal(createdActivities[0].action, 'ticket_updated');

  board.memberRoles = [{ userId: viewerId, role: 'viewer' }];
  await assert.rejects(
    taskService.moveTask(taskId, viewerId, { statusId: 'todo' }),
    (error) => error.statusCode === 403
  );
});

test('bulk-updates selected ticket statuses with backend permission checks', async () => {
  const result = await taskService.bulkUpdateTasks(groupId, memberId, {
    taskIds: [taskId],
    statusId: 'todo',
  });
  assert.equal(result.tasks[0].statusId, 'todo');
  assert.equal(createdActivities[0].action, 'ticket_updated');
  assert.equal(createdActivities[0].changes[0].field, 'statusId');

  board.memberRoles = [{ userId: viewerId, role: 'viewer' }];
  await assert.rejects(
    taskService.bulkUpdateTasks(groupId, viewerId, { taskIds: [taskId], statusId: 'todo' }),
    (error) => error.statusCode === 403
  );
});

test('enforces work-in-progress limits for bulk status changes', async () => {
  board.workflowStatuses.find((status) => status.statusId === 'todo').wipLimit = 1;
  statusTaskCount = 1;
  await assert.rejects(
    taskService.bulkUpdateTasks(groupId, memberId, {
      taskIds: [taskId],
      statusId: 'todo',
    }),
    (error) => error.statusCode === 409
  );
  assert.equal(createdActivities.length, 0);
});

test('enforces configured WIP limits for both ticket creation and status changes', async () => {
  board.workflowStatuses[0].wipLimit = 1;
  statusTaskCount = 1;
  await assert.rejects(
    taskService.createTask(groupId, memberId, { title: 'Over limit' }),
    (error) => error.statusCode === 409
  );

  existingTask.statusId = 'todo';
  await assert.rejects(
    taskService.updateTask(taskId, memberId, { statusId: 'backlog' }),
    (error) => error.statusCode === 409
  );
  assert.equal(createdTasks.length, 0);
});

test('requires subtasks to have a valid parent and protects parent tickets from orphaning', async () => {
  const subtask = await taskService.createTask(groupId, memberId, {
    title: 'Review chapter',
    issueType: 'subtask',
    parentTaskId: taskId,
  });
  assert.equal(subtask.parentTaskId, taskId);
  assert.equal(createdTasks.at(-1).parentTaskId, taskId);

  await assert.rejects(
    taskService.createTask(groupId, memberId, {
      title: 'Missing parent',
      issueType: 'subtask',
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    taskService.createTask(groupId, memberId, {
      title: 'Invalid parent',
      issueType: 'subtask',
      parentTaskId: '64b000000000000000000099',
    }),
    (error) => error.statusCode === 400
  );

  taskRepository.countSubtasks = async () => 1;
  await assert.rejects(
    taskService.deleteTask(taskId, ownerId),
    (error) => error.statusCode === 409
  );
});

test('returns permission-protected task report summaries and validates sprint scope', async () => {
  const report = await taskService.getTaskReport(groupId, ownerId, { sprintId });

  assert.deepEqual(report.summary, {
    total: 3,
    completed: 1,
    open: 2,
    inProgress: 0,
    overdue: 1,
    unassigned: 1,
    completionRate: 33,
  });
  assert.deepEqual(report.statuses.map(({ statusId, count }) => [statusId, count]), [
    ['backlog', 1],
    ['todo', 0],
    ['done', 1],
  ]);
  assert.equal(report.priorities.find(({ name }) => name === 'high').count, 2);
  assert.equal(report.issueTypes.find(({ name }) => name === 'bug').count, 1);
  assert.equal(capturedTaskReport[4], sprintId);

  sprint.boardId = '64b000000000000000000012';
  await assert.rejects(
    taskService.getTaskReport(groupId, ownerId, { sprintId }),
    (error) => error.statusCode === 400
  );

  board.rolePermissions.member.canViewBoard = false;
  await assert.rejects(
    taskService.getTaskReport(groupId, memberId),
    (error) => error.statusCode === 403
  );
});

test('board and ticket keys are protected by unique indexes', () => {
  const boardIndex = TaskBoard.schema.indexes().find(
    ([fields, options]) => fields.groupId === 1 && options.unique
  );
  const ticketKeyIndex = Task.schema.indexes().find(
    ([fields, options]) => fields.boardId === 1 && fields.ticketKey === 1 && options.unique
  );
  const ticketNumberIndex = Task.schema.indexes().find(
    ([fields, options]) => fields.boardId === 1 && fields.ticketNumber === 1 && options.unique
  );

  assert.ok(boardIndex);
  assert.ok(ticketKeyIndex);
  assert.ok(ticketNumberIndex);

  assert.ok(TaskComment.schema.indexes().some(([fields]) =>
    fields.taskId === 1 && fields.deletedAt === 1
  ));
  assert.ok(TaskActivity.schema.indexes().some(([fields]) =>
    fields.taskId === 1 && fields.createdAt === -1
  ));
  assert.ok(Sprint.schema.indexes().some(([, options]) =>
    options.unique && options.partialFilterExpression?.status === 'active'
  ));
  assert.ok(Task.schema.indexes().some(([fields]) =>
    fields.sprintId === 1 && fields.deletedAt === 1
  ));
});
