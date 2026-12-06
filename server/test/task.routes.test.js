const assert = require('node:assert/strict');
const { test } = require('node:test');
const app = require('../src/app');

test('mounts task board API endpoints under the client API prefix', async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  await new Promise((resolve) => server.once('listening', resolve));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/task-boards`;
  const groupId = '64b000000000000000000001';
  const paths = [
    `/groups/${groupId}`,
    `/groups/${groupId}/tasks`,
    `/groups/${groupId}/sprints`,
    `/groups/${groupId}/reports`,
    `/groups/${groupId}/notifications`,
  ];

  for (const path of paths) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 401, `${path} should reach authentication middleware`);
  }
  const backlogResponse = await fetch(`${baseUrl}/tasks/${groupId}/backlog`, { method: 'PATCH' });
  assert.equal(backlogResponse.status, 401, 'backlog migration should reach authentication middleware');
});
