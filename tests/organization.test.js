import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { MissionRepository } from '../src/infrastructure/persistence/mission-repository.js';
import { createHttpServer } from '../src/http/http-server.js';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'organization-'));
  const project = join(root, 'project');
  mkdirSync(project);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { project, directory: join(root, 'state') };
}

async function waitForMission(company, id, status) {
  for (let attempt = 0; attempt < 300; attempt++) {
    const mission = company.get(id);
    if (mission.status === status && !company.activeMissions.has(id)) return mission;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`Expected ${status}, got ${company.get(id).status}`);
}

function hireFrontend(company) {
  return company.organization
    .save('employees', {
      name: 'Replacement FE',
      positionId: 'position-FE',
      instructions: 'Replacement guidance',
      model: 'replacement-model'
    })
    .employees.at(-1);
}

test('approval reassigns an unstarted retired employee and uses the replacement profile', async (t) => {
  const { project, directory } = fixture(t);
  const company = createCompany(directory, async ({ readonly }) => ({
    answer: readonly ? 'PASS\nVerified' : 'Implemented'
  }));
  try {
    const mission = company.create({ project, goal: 'Change button' });
    const replacement = hireFrontend(company);
    company.organization.retire('employee-FE');
    company.start(mission.id);
    const completed = await waitForMission(company, mission.id, 'Acceptance');
    const task = completed.tasks.find(({ role }) => role === 'FE');
    assert.equal(task.employeeId, replacement.id);
    assert.equal(task.runs[0].employeeSnapshot.name, replacement.name);
    assert.equal(task.runs[0].profile.instructions, replacement.instructions);
    assert.equal(task.runs[0].profile.model, replacement.model);
  } finally {
    company.close();
  }
});

test('scheduled mission blocks without an active employee and can retry after hiring', async (t) => {
  const { project, directory } = fixture(t);
  const company = createCompany(directory, async ({ readonly }) => ({
    answer: readonly ? 'PASS\nVerified' : 'Implemented'
  }));
  try {
    const due = Date.now() + 60_000;
    const mission = company.create({
      project,
      goal: 'Change button',
      autonomy: 'semi',
      scheduledFor: new Date(due).toISOString()
    });
    company.organization.retire('employee-FE');
    company.tick(due);
    const blocked = company.get(mission.id);
    assert.equal(blocked.status, 'Blocked');
    assert.match(blocked.events.at(-1).message, /No active employee for FE/);
    assert.equal(blocked.attempts, 0);
    const replacement = hireFrontend(company);
    assert.equal(company.start(mission.id).status, 'Scheduled');
    company.tick(due);
    const completed = await waitForMission(company, mission.id, 'Acceptance');
    assert.equal(completed.tasks.find(({ role }) => role === 'FE').employeeId, replacement.id);
  } finally {
    company.close();
  }
});

test('retirement during an earlier dependency reassigns the task before its first run', async (t) => {
  const { project, directory } = fixture(t);
  let company;
  let replacement;
  company = createCompany(directory, async ({ prompt, readonly }) => {
    if (prompt.startsWith('You are the PM agent')) {
      replacement = hireFrontend(company);
      company.organization.retire('employee-FE');
    }
    return { answer: readonly ? 'PASS\nVerified' : 'Implemented' };
  });
  try {
    const mission = company.create({ project, goal: 'Build an app' });
    company.start(mission.id);
    const completed = await waitForMission(company, mission.id, 'Acceptance');
    const task = completed.tasks.find(({ role }) => role === 'FE');
    assert.equal(task.runs[0].employeeId, replacement.id);
    assert.equal(task.runs[0].profile.model, replacement.model);
  } finally {
    company.close();
  }
});

test('retry preserves the employee and snapshot of a previously attempted task after retirement', async (t) => {
  const { project, directory } = fixture(t);
  let fail = true;
  const company = createCompany(directory, async ({ readonly }) => {
    if (!readonly && fail) throw Error('Simulated failure');
    return { answer: readonly ? 'PASS\nVerified' : 'Implemented' };
  });
  try {
    const mission = company.create({ project, goal: 'Change button' });
    company.start(mission.id);
    const blocked = await waitForMission(company, mission.id, 'Blocked');
    const before = blocked.tasks.find(({ role }) => role === 'FE');
    hireFrontend(company);
    company.organization.retire(before.employeeId);
    fail = false;
    company.start(mission.id);
    const completed = await waitForMission(company, mission.id, 'Acceptance');
    const after = completed.tasks.find(({ role }) => role === 'FE');
    assert.equal(after.employeeId, before.employeeId);
    assert.deepEqual(after.employeeSnapshot, before.employeeSnapshot);
    assert.deepEqual(after.runs[0], before.runs[0]);
    assert.deepEqual(after.runs[1].employeeSnapshot, before.employeeSnapshot);
  } finally {
    company.close();
  }
});

test('organization HTTP management validates references, reporting and retirement and persists records', async (t) => {
  const { directory } = fixture(t);
  const company = createCompany(directory);
  const server = createHttpServer(company);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/organization`;
    const post = async (path, body, expected = 200) => {
      const response = await fetch(url + '/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      assert.equal(response.status, expected);
      return response.json();
    };
    const state = await (await fetch(url)).json();
    assert.equal(state.employees.length, 6);
    assert.ok(state.positions.some((item) => item.role === 'CTO'));
    await post('positions', { id: 'position-CTO', reportsToPositionId: 'position-FE' }, 400);
    const department = (await post('departments', { name: 'Platform' })).departments.at(-1);
    const position = (
      await post('positions', {
        name: 'Platform engineer',
        departmentId: department.id,
        role: 'BE',
        authority: 'Implement approved tasks'
      })
    ).positions.at(-1);
    const first = (await post('employees', { name: 'One', positionId: position.id })).employees.at(
      -1
    );
    const second = (
      await post('employees', { name: 'Two', positionId: position.id, managerId: first.id })
    ).employees.at(-1);
    assert.notEqual(first.id, second.id);
    assert.equal(second.role, 'BE');
    await post('employees', { id: first.id, managerId: second.id }, 400);
    await post('employees', { id: first.id, managerId: 'missing' }, 400);
    await post('employees', { id: first.id, positionId: 'missing' }, 400);
    await post('employees', { id: first.id, profileId: 'default-FE' }, 400);
    await post('retire', { id: first.id }, 400);
    await post('employees', { id: second.id, managerId: null, seniority: 'Senior' });
    await post('retire', { id: first.id });
    await post('employees', { id: first.id, name: 'Retired edit' }, 400);
    const forbidden = await fetch(url + '/departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://example.test' },
      body: JSON.stringify({ name: 'Forbidden' })
    });
    assert.equal(forbidden.status, 403);
    const reopened = createCompany(directory);
    try {
      const employees = reopened.organization.state().employees;
      assert.equal(employees.find((item) => item.id === first.id).status, 'retired');
      assert.equal(employees.find((item) => item.id === second.id).seniority, 'Senior');
    } finally {
      reopened.close();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    company.close();
  }
});

test('legacy migration and new assignments preserve snapshots and isolate employee memory', (t) => {
  const { directory, project } = fixture(t);
  const legacy = new MissionRepository(directory);
  const oldProfile = {
    id: 'default-FE',
    name: 'Old FE',
    role: 'FE',
    model: 'old-model',
    runtime: 'codex',
    instructions: 'Old guidance',
    skills: ''
  };
  legacy.save({
    id: 'legacy',
    project,
    goal: 'Legacy',
    status: 'Accepted',
    tasks: [
      {
        id: 'FE',
        role: 'FE',
        profile: oldProfile,
        status: 'Done',
        runs: [{ id: 'run', profile: oldProfile }]
      }
    ],
    events: [],
    files: []
  });
  legacy.close();
  const company = createCompany(directory);
  try {
    const old = company.get('legacy').tasks[0];
    assert.equal(old.employeeId, 'employee-FE');
    assert.equal(old.employeeSnapshot.instructions, 'Old guidance');
    assert.equal(old.runs[0].employeeId, old.employeeId);
    const first = company.create({ project, goal: 'Change button' });
    const secondEmployee = company.organization
      .save('employees', {
        name: 'Another FE',
        positionId: 'position-FE',
        instructions: 'New guidance'
      })
      .employees.at(-1);
    const second = company.create({ project: join(project, 'other'), goal: 'Change button' });
    const firstTask = first.tasks.find((task) => task.role === 'FE');
    const secondTask = second.tasks.find((task) => task.role === 'FE');
    assert.equal(firstTask.employeeId, 'employee-FE');
    assert.equal(secondTask.employeeId, secondEmployee.id);
    assert.notEqual(
      secondTask.employeeId,
      second.tasks.find((task) => task.role === 'Reviewer').employeeId
    );
    company.studio.saveMemory({
      scope: 'employee',
      target: secondEmployee.id,
      text: 'Private note'
    });
    assert.ok(
      company.studio.memoriesFor(second, secondTask).some((note) => note.text === 'Private note')
    );
    assert.ok(
      !company.studio.memoriesFor(first, firstTask).some((note) => note.text === 'Private note')
    );
    company.organization.save('employees', { id: secondEmployee.id, instructions: 'Edited' });
    assert.equal(
      company.get(second.id).tasks.find((task) => task.role === 'FE').employeeSnapshot.instructions,
      'New guidance'
    );
    company.organization.retire(secondEmployee.id);
    const third = company.create({ project, goal: 'Change button again' });
    assert.equal(third.tasks.find((task) => task.role === 'FE').employeeId, firstTask.employeeId);
    assert.equal(company.get('legacy').tasks[0].profile.model, 'old-model');
  } finally {
    company.close();
  }
  const reopened = createCompany(directory);
  try {
    assert.equal(reopened.get('legacy').tasks[0].employeeSnapshot.instructions, 'Old guidance');
  } finally {
    reopened.close();
  }
});
