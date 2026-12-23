import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCompany } from '../src/company.js';
import { summarizeUsage } from '../public/js/usage.js';
import { replayMission } from '../public/js/replay.js';

test('specialist profiles, scoped memory, metering and replay survive mission execution and restart', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-studio-'));
  const project = join(root, 'project');
  const other = join(root, 'other');
  mkdirSync(project);
  mkdirSync(other);
  const directory = join(root, 'state');
  const calls = [];
  const company = createCompany(directory, async (options) => {
    calls.push(options);
    const usage = { input_tokens: 100, cached_input_tokens: 40, output_tokens: 20 };
    options.onEvent({ type: 'turn.completed', usage });
    return { answer: options.readonly ? 'PASS\nVerified' : 'Implemented', usage };
  });
  const studio = company.studio;
  try {
    assert.equal(studio.state().profiles.length, 5);
    const state = studio.saveProfile({
      role: 'FE',
      name: 'Frontend specialist',
      instructions: 'Use accessible forms',
      skills: 'CSS',
      model: 'test-model',
      rates: { input: 2, cachedInput: 1, output: 8 }
    });
    const profile = state.profiles.find(({ name }) => name === 'Frontend specialist');
    studio.activateProfile(profile.id);
    assert.throws(() => studio.saveProfile({ ...profile, role: 'Reviewer' }), /Invalid profile/);
    const mission = company.create({ project, goal: 'Change button color' });
    const unrelated = company.create({ project: other, goal: 'Change button on other project' });
    studio.saveMemory({ scope: 'company', text: 'COMPANY_NOTE' });
    studio.saveMemory({ scope: 'project', target: mission.id, text: 'PROJECT_NOTE' });
    studio.saveMemory({ scope: 'project', target: unrelated.id, text: 'OTHER_NOTE' });
    const memory = studio
      .saveMemory({ scope: 'agent', target: profile.id, text: 'AGENT_NOTE' })
      .memories.at(-1);
    studio.saveMemory({
      id: memory.id,
      scope: 'agent',
      target: profile.id,
      text: 'EDITED_AGENT_NOTE'
    });
    studio.saveMemory({ scope: 'mission', target: mission.id, text: 'MISSION_NOTE' });
    const deleted = studio.saveMemory({ scope: 'company', text: 'DELETED_NOTE' }).memories.at(-1);
    studio.deleteMemory(deleted.id);
    studio.saveProfile({ ...profile, instructions: 'New guidance' });
    company.start(mission.id);
    for (let i = 0; i < 100 && company.get(mission.id).status === 'Running'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const delivered = company.get(mission.id);
    assert.equal(delivered.status, 'Acceptance');
    assert.equal(calls[0].model, 'test-model');
    assert.match(calls[0].prompt, /Use accessible forms/);
    assert.match(calls[0].prompt, /COMPANY_NOTE.*PROJECT_NOTE.*EDITED_AGENT_NOTE.*MISSION_NOTE/);
    assert.doesNotMatch(calls[0].prompt, /OTHER_NOTE|DELETED_NOTE|New guidance/);
    assert.doesNotMatch(calls[1].prompt, /EDITED_AGENT_NOTE|OTHER_NOTE/);
    const rows = summarizeUsage([delivered]);
    assert.equal(rows[0].cost, 0.00032);
    assert.equal(rows[1].cost, null);
    const eventIndex = delivered.events.findIndex((event) => event.type === 'run.started');
    const frame = replayMission(delivered, eventIndex);
    assert.equal(frame.tasks[0].status, 'Working');
    assert.equal(delivered.tasks[0].status, 'Done');
    assert.equal(replayMission(delivered, delivered.events.length - 1).status, 'Acceptance');
    company.action(mission.id, 'approve');
    const followup = company.create({ project, goal: 'Change button again' });
    assert.ok(
      studio
        .memoriesFor(followup, followup.tasks[0])
        .some(({ id }) => id === 'accepted-' + mission.id)
    );
    assert.ok(
      !studio
        .memoriesFor(unrelated, unrelated.tasks[0])
        .some(({ id }) => id === 'accepted-' + mission.id)
    );
    assert.ok(
      !studio.memoriesFor(followup, followup.tasks[0]).some(({ text }) => text === 'MISSION_NOTE')
    );
  } finally {
    company.close();
  }
  const reopened = createCompany(directory);
  try {
    const state = reopened.studio.state();
    assert.equal(
      state.profiles.find(({ name }) => name === 'Frontend specialist').instructions,
      'New guidance'
    );
    assert.ok(state.memories.some(({ text }) => text === 'EDITED_AGENT_NOTE'));
    assert.ok(!state.memories.some(({ text }) => text === 'DELETED_NOTE'));
  } finally {
    reopened.close();
  }
});

test('legacy usage and event history remain readable', () => {
  const mission = {
    id: 'legacy',
    goal: 'Legacy',
    status: 'Accepted',
    tasks: [{ id: 'FE', role: 'FE', status: 'Done', runs: [{ status: 'Done' }] }],
    events: [
      { type: 'mission.started' },
      { type: 'run.started', taskId: 'FE' },
      { type: 'run.finished', taskId: 'FE', message: 'Done' },
      { type: 'ceo.approve' }
    ]
  };
  assert.equal(replayMission(mission, 1).tasks[0].status, 'Working');
  assert.equal(replayMission(mission, 3).status, 'Accepted');
  const [row] = summarizeUsage([mission]);
  assert.equal(row.measured, false);
  assert.equal(row.cost, null);
});
