const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const Task = require('../src/models/task.model');
const taskRepository = require('../src/repositories/task.repository');

const boardId = '64b000000000000000000005';
const taskId = '64b000000000000000000006';
const originalFind = Task.find;
const originalAggregate = Task.aggregate;
const originalPopulate = Task.populate;
let capturedFind;
let capturedPipeline;

const cursorTask = {
  _id: taskId,
  priority: 'high',
  position: 1000,
  dueDate: new Date('2026-01-10T00:00:00Z'),
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

afterEach(() => {
  Task.find = originalFind;
  Task.aggregate = originalAggregate;
  Task.populate = originalPopulate;
});

test('uses stable ordering and page limits for position and timestamp sorts', async () => {
  for (const [sortBy, expectedSort] of [
    ['position', { position: 1, _id: 1 }],
    ['createdAt', { createdAt: -1, _id: -1 }],
    ['updatedAt', { updatedAt: -1, _id: -1 }],
  ]) {
    capturedFind = null;
    Task.find = (match) => {
      capturedFind = { match };
      return {
        sort(sort) { capturedFind.sort = sort; return this; },
        limit(limit) { capturedFind.limit = limit; return this; },
        populate() { return this; },
        lean: async () => [],
      };
    };

    await taskRepository.listTasks(boardId, [], null, 25, sortBy);

    assert.deepEqual(capturedFind.sort, expectedSort);
    assert.equal(capturedFind.limit, 26);
  }
});

test('uses stable priority ordering and a matching keyset cursor', async () => {
  Task.aggregate = async (pipeline) => {
    capturedPipeline = pipeline;
    return [];
  };
  Task.populate = async (tasks) => tasks;

  await taskRepository.listTasks(boardId, [], cursorTask, 25, 'priority');

  const sortStage = capturedPipeline.find((stage) => stage.$sort);
  const matchStage = capturedPipeline.find((stage) => stage.$match);
  const cursorCondition = matchStage.$match.$and.at(-1);
  assert.deepEqual(sortStage.$sort, { _sortPriority: 1, position: 1, _id: 1 });
  assert.ok(cursorCondition.$or.some((condition) =>
    condition.priority?.$in?.includes('low')
  ));
  assert.ok(cursorCondition.$or.some((condition) =>
    condition.priority === 'high' && condition.position?.$gt === cursorTask.position
  ));
});

test('sorts dated tasks before undated tasks and keeps cursor pagination stable', async () => {
  Task.aggregate = async (pipeline) => {
    capturedPipeline = pipeline;
    return [];
  };
  Task.populate = async (tasks) => tasks;

  await taskRepository.listTasks(boardId, [], cursorTask, 25, 'dueDate');

  const sortStage = capturedPipeline.find((stage) => stage.$sort);
  const matchStage = capturedPipeline.find((stage) => stage.$match);
  const cursorCondition = matchStage.$match.$and.at(-1);
  assert.deepEqual(sortStage.$sort, {
    _sortDueDateMissing: 1,
    dueDate: 1,
    position: 1,
    _id: 1,
  });
  assert.ok(cursorCondition.$or.some((condition) => condition.dueDate?.$gt === cursorTask.dueDate));
  assert.ok(cursorCondition.$or.some((condition) => condition.dueDate === null));
});
