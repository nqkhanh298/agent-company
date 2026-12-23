import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { plan, validate } from '../src/domain/swarm-plan.js';
import { copy, manifest, merge } from '../src/infrastructure/workspace/file-snapshot.js';

const setup = (runtime) => {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-'));
  const project = join(root, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'index.html'), '<button style="color:red">Hello</button>');
  const directory = join(root, 'state');
  return { project, directory, company: createCompany(directory, runtime) };
};
async function wait(company, id) {
  for (let i = 0; i < 200; i++) {
    const m = company.get(id);
    if (!['Running', 'Cancelling'].includes(m.status)) return m;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('Timed out');
}
test('independent review requests a repair before acceptance; publish and reopen', async () => {
  let reviews = 0;
  const { project, directory, company } = setup(async ({ cwd, readonly }) => {
    if (!readonly) {
      writeFileSync(join(cwd, 'index.html'), '<button style="color:blue">Hello</button>');
      return { answer: 'Updated button', usage: null };
    }
    return {
      answer: ++reviews === 1 ? 'FAIL\nRepair required' : 'PASS\nVerified blue',
      usage: null
    };
  });
  const m = company.create({ project, goal: 'Change button color' });
  company.start(m.id);
  const delivered = await wait(company, m.id);
  assert.equal(delivered.status, 'Acceptance');
  assert.equal(delivered.attempts, 4);
  assert.match(readFileSync(join(project, 'index.html'), 'utf8'), /red/);
  company.action(m.id, 'approve');
  assert.match(readFileSync(join(project, 'index.html'), 'utf8'), /blue/);
  assert.equal(createCompany(directory).get(m.id).status, 'Accepted');
  assert.equal(
    delivered.events.every((e, i) => e.sequence === i + 1),
    true
  );
});
test('reject cycles and detect competing file edits', () => {
  assert.deepEqual(
    plan('FE and BE').map((task) => task.role),
    ['PM', 'FE', 'BE', 'QA', 'Reviewer']
  );
  const tasks = plan('UI and API');
  tasks[0].dependencies = ['Reviewer'];
  assert.throws(() => validate(tasks), /dependency/);
  const { project } = setup();
  const a = project + '-a',
    b = project + '-b',
    base = manifest(project);
  copy(project, a);
  copy(project, b);
  writeFileSync(join(a, 'index.html'), 'first');
  writeFileSync(join(b, 'index.html'), 'second');
  merge(a, project, base);
  assert.throws(() => merge(b, project, base), /File conflict/);
});

test('Vietnamese game request includes frontend, backend and independent reviewers', () => {
  const tasks = plan('Xây dựng trò chơi rắn săn mồi đơn giản, phong cách hoạt hình');
  assert.deepEqual(
    tasks.map((task) => task.role),
    ['PM', 'FE', 'BE', 'QA', 'Reviewer']
  );
  assert.deepEqual(tasks.find((task) => task.role === 'QA').dependencies, ['FE', 'BE']);
  assert.deepEqual(
    plan('Change button color').map((task) => task.role),
    ['FE', 'Reviewer']
  );
  assert.deepEqual(
    plan('Add API endpoint').map((task) => task.role),
    ['BE', 'QA', 'Reviewer']
  );
  assert.deepEqual(
    plan('Xây dựng sản phẩm mới').map((task) => task.role),
    ['PM', 'FE', 'BE', 'QA', 'Reviewer']
  );
});

test('repeated rejection of identical integrated files stops before using all runs', async () => {
  const { project, company } = setup(async ({ readonly }) => ({
    answer: readonly ? 'FAIL\nRequired interface is missing' : 'Checked the implementation',
    usage: null
  }));
  const mission = company.create({ project, goal: 'Add API endpoint' });
  company.start(mission.id);
  const blocked = await wait(company, mission.id);
  assert.equal(blocked.status, 'Blocked');
  assert.equal(blocked.attempts, 4);
  assert.match(blocked.events.at(-1).message, /Repair stalled: QA/);
  assert.equal(blocked.tasks.find((task) => task.role === 'QA').status, 'Blocked');
  assert.equal(blocked.tasks.find((task) => task.role === 'Reviewer').runs.length, 0);
  const failures = blocked.events.filter((event) => event.type === 'review.changes_requested');
  assert.equal(failures.length, 2);
  assert.equal(failures[0].detail.artifactVersion, failures[1].detail.artifactVersion);
  company.close();
});

test('legacy execution limits do not stop a mission on retry', async () => {
  const { company, project } = setup(async ({ readonly, timeout }) => {
    assert.equal(timeout, undefined);
    return { answer: readonly ? 'PASS' : 'Implemented' };
  });
  const mission = company.create({ project, goal: 'Change button color' });
  Object.assign(mission, { status: 'Blocked', attempts: 12, maxRuns: 12, timeout: 300 });
  company.repository.save(mission);
  company.start(mission.id);
  const result = await wait(company, mission.id);
  assert.equal(result.status, 'Acceptance');
  assert.equal(result.attempts, 14);
  company.close();
});
test('cancellation waits for runner and preserves source', async () => {
  const { project, company } = setup(
    ({ signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Stopped')), { once: true });
      })
  );
  const m = company.create({ project, goal: 'Change button' });
  company.start(m.id);
  company.action(m.id, 'cancel');
  assert.equal((await wait(company, m.id)).status, 'Cancelled');
});
test('CEO can cancel a blocked mission and create a new mission', async () => {
  const { project, company } = setup(async () => {
    throw new Error('QA unavailable');
  });
  const mission = company.create({ project, goal: 'Change button color' });
  company.start(mission.id);
  const blocked = await wait(company, mission.id);
  assert.equal(blocked.status, 'Blocked');
  const cancelled = company.action(mission.id, 'cancel');
  assert.equal(cancelled.status, 'Cancelled');
  assert.equal(cancelled.attempts, blocked.attempts);
  assert.throws(() => company.start(mission.id), /Cannot start/);
  assert.match(readFileSync(join(project, 'index.html'), 'utf8'), /red/);
  const next = company.create({ project, goal: 'Change button text' });
  assert.equal(next.status, 'Awaiting approval');
  assert.notEqual(next.id, mission.id);
  company.close();
});
test('mixed team uses contract, parallel writers and QA on integrated changes', async () => {
  let active = 0,
    peak = 0,
    qa = 0;
  const { project, company } = setup(async ({ cwd, prompt, readonly }) => {
    if (prompt.startsWith('You are the PM')) return { answer: 'Contract: GET /total returns 150' };
    if (!readonly) {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 20));
      writeFileSync(
        join(cwd, prompt.startsWith('You are the FE') ? 'ui.js' : 'api.js'),
        'export const total = 150;'
      );
      active--;
      return { answer: 'Implemented contract' };
    }
    assert.match(readFileSync(join(cwd, 'api.js'), 'utf8'), /150/);
    assert.match(readFileSync(join(cwd, 'ui.js'), 'utf8'), /150/);
    if (prompt.startsWith('You are the QA') && ++qa === 1)
      return { answer: 'FAIL\nTest fixture requires repair' };
    return { answer: 'PASS\nBoth files match contract' };
  });
  const m = company.create({ project, goal: 'Build UI and API' });
  company.start(m.id);
  const delivered = await wait(company, m.id);
  assert.equal(delivered.status, 'Acceptance');
  assert.equal(peak, 2);
  assert.equal(qa, 2);
  assert.deepEqual(delivered.files.sort(), ['api.js', 'ui.js']);
});
test('restart marks interrupted work paused and retains event history', () => {
  const { project, directory, company } = setup();
  const m = company.create({ project, goal: 'Change button' });
  m.status = 'Running';
  m.tasks[0].status = 'Working';
  company.events.record(m, 'run.started', 'Simulated old process');
  company.close();
  const reopened = createCompany(directory);
  const recovered = reopened.get(m.id);
  assert.equal(recovered.status, 'Paused');
  assert.equal(recovered.tasks[0].status, 'Blocked');
  assert.equal(recovered.events.at(-1).type, 'mission.interrupted');
  assert.equal(recovered.events.length, 3);
});
test('CEO may request changes then create a follow-up mission', async () => {
  const { project, company } = setup(async ({ cwd, readonly, prompt }) => {
    if (readonly) return { answer: 'PASS\nVerified' };
    writeFileSync(join(cwd, 'index.html'), prompt.includes('Make it green') ? 'green' : 'blue');
    return { answer: 'Implemented' };
  });
  const m = company.create({ project, goal: 'Change button color' });
  company.start(m.id);
  assert.equal((await wait(company, m.id)).status, 'Acceptance');
  company.action(m.id, 'changes', 'Make it green');
  company.start(m.id);
  assert.equal((await wait(company, m.id)).status, 'Acceptance');
  company.action(m.id, 'approve');
  assert.equal(readFileSync(join(project, 'index.html'), 'utf8'), 'green');
  const next = company.action(m.id, 'continue', 'Add API endpoint');
  assert.notEqual(next.id, m.id);
  assert.equal(next.project, project);
  assert.equal(next.status, 'Awaiting approval');
});
