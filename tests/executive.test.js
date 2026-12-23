import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { setTimeout as wait } from 'node:timers/promises';

function fixture(t, runtime) {
  const root = mkdtempSync(join(tmpdir(), 'executive-'));
  const project = join(root, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'index.html'), 'Original');
  const company = createCompany(join(root, 'state'), runtime);
  t.after(() => {
    company.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { company, project };
}

test('COO clarification, validated graph, fallback and confirmation', async (t) => {
  let answer;
  const { company, project } = fixture(t, async (options) => {
    assert.notEqual(options.cwd, project);
    assert.equal(options.readonly, true);
    assert.equal(readFileSync(join(options.cwd, 'index.html'), 'utf8'), 'Original');
    return { answer: JSON.stringify(answer) };
  });
  const { id } = company.create({ project, goal: 'button' });
  const ask = (text) => company.executive.ask({ id, text, planning: true });
  answer = { reply: 'Offline?', question: true };
  await ask('Plan');
  assert.throws(() => company.start(id), /Offline/);
  answer = {
    reply: 'Ready',
    complexity: 'medium',
    estimate: '1000 tokens',
    tasks: [
      { role: 'BE', title: 'Storage' },
      { role: 'Reviewer', title: 'Verify' }
    ]
  };
  await ask('Yes');
  assert.deepEqual(company.get(id).tasks[1].dependencies, ['BE']);
  answer.tasks[0].dependencies = ['Reviewer'];
  await ask('Cycle');
  assert.equal(company.get(id).events.at(-1).detail.fallback, true);
  assert.deepEqual(company.get(id).tasks[0].dependencies, []);
  const result = await company.executive.ask({ id, text: 'ưu tiên cao' });
  assert.equal(result.command.value, 'high');
  assert.equal(company.get(id).priority, 'normal');
});

test('failed evidence blocks review, retry requires new evidence and acceptance checks digest', async (t) => {
  let checks = 0,
    reviews = 0;
  const { company, project } = fixture(t, async ({ readonly, cwd }) => {
    if (readonly) reviews++;
    else writeFileSync(join(cwd, 'index.html'), 'Change ' + checks);
    return { answer: 'PASS' };
  });
  company.workspace.inspect = async () => [
    { errors: ++checks === 1 ? ['Broken'] : [] },
    { errors: [] }
  ];
  const { id } = company.create({ project, goal: 'button', browserCheck: true });
  async function execute() {
    company.start(id);
    while (company.activeMissions.has(id)) await wait(10);
    return company.get(id);
  }
  assert.equal((await execute()).status, 'Blocked');
  assert.equal(reviews, 0);
  assert.equal((await execute()).status, 'Acceptance');
  assert.equal(reviews, 1);
  writeFileSync(join(company.workspace.integrated({ id }), 'index.html'), 'Other');
  assert.throws(() => company.action(id, 'approve'), /expired/);
  assert.equal(readFileSync(join(project, 'index.html'), 'utf8'), 'Original');
});

test('pause cancels active run and allows explicit resume', async (t) => {
  let waiting = true;
  const { company, project } = fixture(t, async ({ signal }) => {
    if (waiting) await wait(10000, null, { signal });
    return { answer: 'PASS' };
  });
  const { id } = company.create({ project, goal: 'button' });
  company.start(id);
  company.action(id, 'pause');
  while (company.activeMissions.has(id)) await wait(5);
  assert.equal(company.get(id).status, 'Paused');
  waiting = false;
  company.start(id);
  while (company.activeMissions.has(id)) await wait(5);
  assert.equal(company.get(id).status, 'Acceptance');
});

test('COO revises a blocked plan once and waits for the CEO', async (t) => {
  let calls = 0;
  const { company, project } = fixture(t, async ({ prompt }) => {
    if (!prompt.startsWith('You are the COO.')) throw Error('missing contract');
    calls++;
    if (calls === 1)
      return {
        answer: JSON.stringify({
          reply: 'First',
          complexity: 'small',
          estimate: '500 tokens',
          tasks: [
            { role: 'FE', title: 'Implement' },
            { role: 'Reviewer', title: 'Verify' }
          ]
        })
      };
    assert.match(prompt, /missing contract/);
    return {
      answer: JSON.stringify({
        reply: 'Contract first',
        complexity: 'medium',
        estimate: '2000 tokens',
        tasks: [
          { role: 'PM', title: 'Specify contract' },
          { role: 'FE', title: 'Implement' },
          { role: 'Reviewer', title: 'Verify' }
        ]
      })
    };
  });
  const { id } = company.create({ project, goal: 'button', aiPlan: true });
  assert.throws(() => company.start(id), /COO/);
  await company.executive.ask({ id, text: 'Plan', planning: true });
  company.start(id);
  for (
    let i = 0;
    i < 100 && !company.get(id).events.some((event) => event.type === 'coo.replan');
    i++
  )
    await wait(10);
  const mission = company.get(id);
  assert.equal(mission.status, 'Blocked');
  assert.equal(calls, 2);
  assert.deepEqual(mission.tasks.find((task) => task.role === 'FE').dependencies, ['PM']);
  assert.equal(mission.tasks.find((task) => task.role === 'FE').runs.length, 1);
});

test('environment blocker stops repair and host evidence unlocks independent review only for the tested artifact', async (t) => {
  let implementations = 0,
    reviews = 0;
  const { company, project } = fixture(t, async ({ readonly, prompt }) => {
    if (!readonly) {
      implementations++;
      return { answer: 'Implemented' };
    }
    reviews++;
    if (reviews === 1) return { answer: 'BLOCKED\nEPERM on browser launch' };
    assert.match(prompt, /Host verification for exact current integrated artifact/);
    return { answer: 'PASS\nInspected host evidence' };
  });
  const { id } = company.create({ project, goal: 'button' });
  async function run() {
    company.start(id);
    while (company.activeMissions.has(id)) await wait(5);
    return company.get(id);
  }
  let mission = await run();
  assert.equal(mission.status, 'Blocked');
  assert.equal(mission.hostCheckRequired, true);
  assert.equal(implementations, 1);
  assert.equal(reviews, 1);
  mission = await run();
  assert.equal(mission.status, 'Blocked');
  assert.equal(reviews, 1);
  company.workspace.hostCheck = async () =>
    ['npm ci', 'format', 'test', 'browser'].map((label) => ({
      label,
      code: 0,
      output: 'Verified'
    }));
  mission = await company.action(id, 'host-check');
  assert.equal(mission.hostEvidence.ok, true);
  mission = await run();
  assert.equal(mission.status, 'Acceptance');
  assert.equal(implementations, 1);
  assert.equal(reviews, 2);
  writeFileSync(join(company.workspace.integrated({ id }), 'index.html'), 'Changed');
  assert.throws(() => company.action(id, 'approve'), /Host verification required/);
});

test('failed host checks remain blocked and CEO can request repairs', async (t) => {
  const { company, project } = fixture(t, async ({ readonly }) => ({
    answer: readonly ? 'BLOCKED\nSandbox denied' : 'Implemented'
  }));
  const { id } = company.create({ project, goal: 'button' });
  company.start(id);
  while (company.activeMissions.has(id)) await wait(5);
  company.workspace.hostCheck = async () => [
    { label: 'test', code: 1, output: 'Assertion failed' }
  ];
  const mission = await company.action(id, 'host-check');
  assert.equal(mission.hostEvidence.ok, false);
  assert.equal(mission.tasks[0].status, 'Done');
  const repair = company.action(id, 'host-repair');
  assert.equal(repair.tasks[0].status, 'Backlog');
  assert.match(repair.feedback, /Assertion failed/);
});
