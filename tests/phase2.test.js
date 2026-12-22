import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { MissionStore } from '../public/js/mission-store.js';
import { OfficeNavigation, obstacle } from '../public/js/office/navigation.js';

test('office navigation routes around a wall and never falls back to walking through it', () => {
  const navigation = new OfficeNavigation([obstacle(0, 0, 0.12, 4.8)]);
  const start = [-2, 0];
  const end = [2, 0];
  assert.equal(navigation.canWalk(start, end), false);
  const path = navigation.findPath(start, end);
  assert.deepEqual(path.at(-1), end);
  assert.ok(path.some(([, z]) => Math.abs(z) > 2.4));
  assert.ok(
    path.every((point, index) => navigation.canWalk(index ? path[index - 1] : start, point))
  );
  assert.deepEqual(navigation.findPath(start, [0, 0]), []);
});

function fixture(runtime) {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-phase2-'));
  const project = join(root, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'index.html'), '<button>Hi</button>');
  return { company: createCompany(join(root, 'state'), runtime), project };
}

async function waitFor(company, id, status) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const mission = company.get(id);
    if (mission.status === status) return mission;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for ' + status);
}

test('CEO communication while running is persisted and decision restarts the affected plan', async () => {
  const prompts = [];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { company, project } = fixture(async ({ prompt, cwd, readonly }) => {
    prompts.push(prompt);
    if (prompts.length === 1) await gate;
    if (!readonly) writeFileSync(join(cwd, 'index.html'), '<button>Updated</button>');
    return { answer: readonly ? 'PASS\nChecked' : 'Updated', usage: null };
  });
  const mission = company.create({ project, goal: 'Change button color' });
  company.start(mission.id);
  company.communicate(mission.id, { channel: 'dm:FE', text: 'Private guidance', kind: 'message' });
  company.communicate(mission.id, { channel: 'meeting', text: 'Use green', kind: 'decision' });
  release();
  const finished = await waitFor(company, mission.id, 'Acceptance');
  assert.equal(finished.decisionVersion, 1);
  assert.equal(finished.appliedDecisionVersion, 1);
  assert.equal(finished.attempts, 3);
  assert.match(prompts[1], /Private guidance/);
  assert.match(prompts[1], /Use green/);
  assert.doesNotMatch(prompts[2], /Private guidance/);
  assert.match(prompts[2], /Use green/);
  assert.equal(
    finished.events.filter((event) => event.type.startsWith('communication.')).length,
    2
  );
  assert.ok(finished.events.every((event, index) => event.sequence === index + 1));
  company.communicate(mission.id, { channel: 'project', text: 'Change again', kind: 'decision' });
  assert.equal(company.get(mission.id).status, 'Changes requested');
  assert.throws(
    () => company.communicate(mission.id, { channel: 'dm:missing', text: 'Hi' }),
    /Unknown channel/
  );
  company.close();
});

test('selection and connection state are shared across office panels, stale snapshots do not erase events', () => {
  const values = new Map();
  const store = new MissionStore({
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value)
  });
  const mission = {
    id: 'one',
    project: 'example',
    tasks: [{ id: 'FE', status: 'Blocked' }],
    events: [{ id: 'e1' }]
  };
  store.update({ missions: [mission], agents: [] });
  store.selectTask('FE');
  for (const panel of [null, 'management', 'swarm', 'messages', 'team']) {
    store.openPanel = panel;
    assert.equal(store.selectedTask.id, 'FE');
  }
  store.update({ missions: [{ ...mission, events: [] }], agents: [] });
  assert.equal(store.selectedMission.events.length, 1);
  store.connected = false;
  assert.equal(store.selectedTask.status, 'Blocked');
});
