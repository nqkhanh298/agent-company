import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { MissionStore } from '../public/js/mission-store.js';
import { OfficeNavigation, obstacle } from '../public/js/office/navigation.js';
import { PoolMotion, SHOT_TIME } from '../public/js/office/pool-motion.js';
import { OfficeActivities } from '../public/js/office/activities.js';

test('idle walking uses the original speed and the break starts after arrival', () => {
  const station = {
    x: 0,
    z: 0,
    role: 'FE',
    data: { connected: true, tone: 'idle' },
    character: { body: { position: { x: 0, z: 0.99 }, rotation: {} }, animate() {} },
    anchor: { set() {} }
  };
  const activities = new OfficeActivities([station], new OfficeNavigation([]));
  activities.assign([station], { pose: 'pool', spots: [[4, 0.99, 0]] });
  activities.step(0, 0.1, false);
  assert.ok(Math.abs(station.character.body.position.x - 0.35) < 0.001);
  assert.equal(station.activity.arrivedAt, null);
  activities.step(12_000, 0.1, false);
  assert.ok(station.activity);
});

test('pool balls wait for cue contact, collide, and settle within the table', () => {
  const motion = new PoolMotion();
  const initial = motion.balls.map((ball) => [ball.x, ball.z]);
  motion.update(SHOT_TIME - 0.1);
  assert.deepEqual(
    motion.balls.map((ball) => [ball.x, ball.z]),
    initial
  );
  motion.update(SHOT_TIME + 1);
  assert.ok(motion.balls.slice(1).some((ball, index) => ball.x !== initial[index + 1][0]));
  motion.update(SHOT_TIME + 7);
  assert.ok(
    motion.balls.every(
      (ball) =>
        Math.hypot(ball.vx, ball.vz) < 0.01 && Math.abs(ball.x) <= 1.25 && Math.abs(ball.z) <= 0.62
    )
  );
});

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

test('cancelling the selected mission clears the office and keeps history accessible', () => {
  const values = new Map([['mission', 'current']]);
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value)
  };
  const mission = {
    id: 'current',
    project: 'example',
    status: 'Running',
    tasks: [{ id: 'FE' }],
    events: []
  };
  const other = { id: 'older', project: 'example', status: 'Blocked', tasks: [], events: [] };
  const store = new MissionStore(storage);
  const update = (current) => store.update({ missions: [current, other], agents: [] });
  update(mission);
  store.selectTask('FE', 'FE');
  update({ ...mission, status: 'Cancelling', events: [{ id: 'e1' }] });
  assert.equal(store.selectedId, mission.id);
  const cancelled = { ...mission, status: 'Cancelled', events: [{ id: 'e1' }, { id: 'e2' }] };
  update(cancelled);
  assert.equal(store.selectedMission, undefined);
  assert.equal(store.selectedTaskId, null);
  assert.equal(store.selectedAgent, null);
  assert.equal(values.get('mission'), '');
  update(mission);
  assert.equal(store.selectedMission, undefined);
  assert.equal(store.visibleMissions.length, 2);
  store.select(mission.id);
  update(cancelled);
  assert.equal(store.selectedMission.status, 'Cancelled');
  assert.equal(values.get('mission'), '');
  const reopened = new MissionStore(storage);
  reopened.update({ missions: [cancelled, other], agents: [] });
  assert.equal(reopened.selectedMission, undefined);
  values.set('mission', mission.id);
  const legacy = new MissionStore(storage);
  legacy.update({ missions: [cancelled, other], agents: [] });
  assert.equal(legacy.selectedMission, undefined);
  legacy.select(other.id);
  assert.equal(legacy.selectedMission.status, 'Blocked');
});
