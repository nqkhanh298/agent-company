import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createCompany } from '../src/company.js';
import { CompanyDispatcher } from '../src/application/company-dispatcher.js';
import { officeAssignment } from '../public/js/views/office.js';
import {
  externalArguments,
  parseExternalResult,
  executeExternal
} from '../src/infrastructure/runtime/external-runtime.js';

function setup(runtime) {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-operations-'));
  const directory = join(root, 'state');
  const project = (name) => {
    const path = join(root, name);
    mkdirSync(path);
    writeFileSync(join(path, 'index.txt'), 'original');
    return path;
  };
  return { company: createCompany(directory, runtime), directory, project };
}

async function until(check) {
  for (let i = 0; i < 200; i++) {
    const value = check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out');
}

test('company dispatcher reserves roles and slots, sorts waiting priority and cancels queued work', async () => {
  const dispatcher = new CompanyDispatcher();
  const order = [];
  const releases = new Map();
  const submit = (id, role, priority, controller = new AbortController()) =>
    dispatcher.run(
      { id, priority },
      { id: role, role },
      controller.signal,
      () =>
        new Promise((resolve) => {
          order.push(id);
          releases.set(id, resolve);
        })
    );
  const first = submit('first', 'FE', 'normal');
  const other = submit('other', 'BE', 'normal');
  const low = submit('low', 'FE', 'low');
  const high = submit('high', 'FE', 'high');
  const controller = new AbortController();
  const cancelled = submit('cancelled', 'QA', 'high', controller);
  const rejection = assert.rejects(cancelled, /Cancelled/);
  controller.abort();
  await rejection;
  assert.deepEqual(order, ['first', 'other']);
  releases.get('other')();
  await other;
  assert.equal(dispatcher.state().running.length, 1);
  releases.get('first')();
  await first;
  assert.deepEqual(order, ['first', 'other', 'high']);
  releases.get('high')();
  await high;
  assert.equal(order.at(-1), 'low');
  releases.get('low')();
  await low;
  assert.equal(dispatcher.state().running.length, 0);
});

test('missions share two stations across projects and same-project work waits for acceptance with a fresh snapshot', async () => {
  const gates = new Map();
  let running = 0;
  let peak = 0;
  const { company, project } = setup(async ({ readonly, prompt, cwd }) => {
    if (readonly) return { answer: 'PASS\nVerified', usage: null };
    const goal = prompt.match(/Mission: ([^\n]+)/)[1];
    running++;
    peak = Math.max(peak, running);
    if (goal !== 'Change button again') await new Promise((resolve) => gates.set(goal, resolve));
    if (goal === 'Change button again')
      assert.equal(readFileSync(join(cwd, 'index.txt'), 'utf8'), 'Change button first');
    writeFileSync(join(cwd, 'index.txt'), goal);
    running--;
    return { answer: 'Implemented', usage: null };
  });
  const a = project('a');
  const b = project('b');
  const first = company.create({ project: a, goal: 'Change button first' });
  const second = company.create({ project: b, goal: 'Add API endpoint' });
  const queued = company.create({ project: a, goal: 'Change button again' });
  company.start(first.id);
  company.start(second.id);
  assert.equal(company.start(queued.id).status, 'Queued');
  await until(() => gates.size === 2);
  assert.equal(peak, 2);
  const store = {
    selectedId: first.id,
    selectedMission: company.get(first.id),
    missions: company.list()
  };
  assert.equal(officeAssignment(store, 'BE').mission.id, second.id);
  gates.get(first.goal)();
  gates.get(second.goal)();
  await until(
    () =>
      company.get(first.id).status === 'Acceptance' &&
      company.get(second.id).status === 'Acceptance'
  );
  assert.equal(company.get(queued.id).status, 'Queued');
  company.action(first.id, 'approve');
  await until(() => company.get(queued.id).status === 'Acceptance');
  assert.equal(readFileSync(join(a, 'index.txt'), 'utf8'), first.goal);
  company.close();
});

test('scheduled autonomy and recurrence persist across restart without duplicate occurrences', async () => {
  const runtime = async ({ readonly, cwd }) => {
    if (!readonly) writeFileSync(join(cwd, 'index.txt'), 'scheduled');
    return { answer: readonly ? 'PASS\nVerified' : 'Implemented', usage: null };
  };
  const { company, project, directory } = setup(runtime);
  const path = project('scheduled');
  const due = Date.now() + 60_000;
  const mission = company.create({
    project: path,
    goal: 'Change button',
    autonomy: 'autonomous',
    recurrence: 'daily',
    scheduledFor: new Date(due).toISOString()
  });
  assert.equal(mission.status, 'Scheduled');
  company.close();
  const reopened = createCompany(directory, runtime);
  reopened.tick(due - 1);
  assert.equal(reopened.get(mission.id).status, 'Scheduled');
  reopened.tick(due);
  await until(() => reopened.get(mission.id).status === 'Accepted');
  assert.equal(readFileSync(join(path, 'index.txt'), 'utf8'), 'scheduled');
  reopened.tick(due);
  reopened.tick(due);
  const children = reopened.list().filter((item) => item.previousMissionId === mission.id);
  assert.equal(children.length, 1);
  assert.equal(children[0].status, 'Scheduled');
  reopened.cancel(children[0].id);
  reopened.tick(due + 2 * 86_400_000);
  assert.equal(reopened.list().length, 2);
  reopened.close();
});

test('templates snapshot specialist runtime, semi-autonomy preserves CEO acceptance and review cannot mutate evidence', async () => {
  const options = [];
  const { company, project } = setup(async (input) => {
    options.push(input);
    if (!input.readonly) writeFileSync(join(input.cwd, 'index.txt'), 'changed');
    return { answer: input.readonly ? 'PASS\nVerified' : 'Implemented', usage: null };
  });
  const path = project('template');
  const state = company.studio.saveProfile({
    role: 'FE',
    name: 'Claude specialist',
    runtime: 'claude',
    model: 'sonnet'
  });
  const profile = state.profiles.find(({ name }) => name === 'Claude specialist');
  assert.throws(() => company.studio.saveTemplate({ name: 'Invalid', roles: ['FE'] }), /reviewer/);
  const templateState = company.studio.saveTemplate({
    name: 'Custom team',
    roles: ['FE', 'Reviewer'],
    profiles: { FE: profile.id }
  });
  const template = templateState.templates.find(({ name }) => name === 'Custom team');
  const mission = company.create({
    project: path,
    goal: 'Add API',
    templateId: template.id,
    autonomy: 'semi'
  });
  await until(() => company.get(mission.id).status === 'Acceptance');
  assert.equal(options[0].runtime, 'claude');
  assert.equal(options[0].model, 'sonnet');
  assert.equal(options[1].runtime, 'codex');
  assert.deepEqual(
    mission.tasks.map(({ role }) => role),
    ['FE', 'Reviewer']
  );
  assert.equal(readFileSync(join(path, 'index.txt'), 'utf8'), 'original');
  company.action(mission.id, 'approve');
  company.close();

  const bad = setup(async ({ readonly, cwd }) => {
    if (readonly) writeFileSync(join(cwd, 'index.txt'), 'tampered');
    return { answer: readonly ? 'PASS\nVerified' : 'Implemented' };
  });
  const rejected = bad.company.create({
    project: bad.project('bad'),
    goal: 'Change button',
    autonomy: 'autonomous'
  });
  await until(() => bad.company.get(rejected.id).status === 'Blocked');
  assert.match(bad.company.get(rejected.id).events.at(-1).message, /changed the reviewed artifact/);
  bad.company.close();
});

test('external adapters use restricted permissions and normalize reported usage', () => {
  const claude = externalArguments('claude', { readonly: true, model: 'sonnet' });
  assert.ok(claude.includes('--restricted'));
  assert.ok(claude.includes('Read,Glob,Grep'));
  assert.ok(!claude.includes('Read,Glob,Grep,Edit,Write'));
  assert.ok(!claude.includes('--dangerously-skip-permissions'));
  assert.ok(externalArguments('gemini', { readonly: false }).includes('--sandbox'));
  assert.ok(externalArguments('gemini', { readonly: true }).includes('plan'));
  const result = parseExternalResult('claude', {
    subtype: 'success',
    result: 'PASS',
    usage: {
      input_tokens: 5,
      cache_read_input_tokens: 10,
      cache_creation_input_tokens: 2,
      output_tokens: 3
    }
  });
  assert.deepEqual(result.usage, { input_tokens: 17, cached_input_tokens: 10, output_tokens: 3 });
  const gemini = parseExternalResult('gemini', {
    response: 'PASS',
    stats: {
      models: {
        test: { tokens: { input: 500, prompt: 1000, cached: 500, candidates: 200, thoughts: 100 } }
      }
    }
  });
  assert.deepEqual(gemini.usage, {
    input_tokens: 1000,
    cached_input_tokens: 500,
    output_tokens: 300
  });
});

test('external runtime executes the configured JavaScript CLI without a shell and consumes JSON', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-cli-'));
  const entry = join(root, 'fixture.mjs');
  writeFileSync(
    entry,
    `let prompt = '';
    for await (const chunk of process.stdin) prompt += chunk;
    const args = process.argv.slice(2);
    console.log(JSON.stringify({
      subtype: 'success', result: prompt + ' | ' + args.join(' '),
      usage: { input_tokens: 10, output_tokens: 2 }
    }));`
  );
  const previous = process.env.AGENT_COMPANY_CLAUDE;
  process.env.AGENT_COMPANY_CLAUDE = entry;
  try {
    const events = [];
    const result = await executeExternal('claude', {
      cwd: root,
      prompt: 'Prompt with literal $() and quotes',
      readonly: true,
      signal: new AbortController().signal,
      onEvent: (event) => events.push(event)
    });
    assert.match(result.answer, /Prompt with literal \$\(\) and quotes/);
    assert.match(result.answer, /--permission-mode plan/);
    assert.equal(result.usage.input_tokens, 10);
    assert.equal(events.at(-1).type, 'runtime.completed');
  } finally {
    if (previous === undefined) delete process.env.AGENT_COMPANY_CLAUDE;
    else process.env.AGENT_COMPANY_CLAUDE = previous;
  }
});
