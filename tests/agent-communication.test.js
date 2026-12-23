import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createCompany } from '../src/company.js';
import { appendEvent } from '../src/domain/mission.js';
import { AgentMailbox } from '../src/application/agent-mailbox.js';
import { openMailboxBridge } from '../src/infrastructure/runtime/mailbox-bridge.js';
import { buildArguments } from '../src/infrastructure/runtime/codex-runtime.js';

async function until(check) {
  for (let i = 0; i < 200; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out');
}

test('all six members can communicate, active peers reply in-session and inactive members receive real consultation turns', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agent-company-chat-'));
  const project = join(root, 'project');
  mkdirSync(project);
  const calls = [];
  let liveReply;
  const company = createCompany(
    join(root, 'state'),
    async ({ prompt, communication, readonly, cwd }) => {
      const role = prompt.match(/^You are the (\w+) agent/)[1];
      const consultation = prompt.includes('Consultation only.');
      calls.push({ role, consultation, readonly });
      const inbox = await communication.call('read_inbox');
      const answerFrom = (from) =>
        inbox.find((message) => message.kind === 'reply' && message.from === from);
      if (consultation) {
        assert.equal(readonly, true);
        const question = inbox.find(
          (message) =>
            message.kind === 'question' &&
            message.to === role &&
            !inbox.some((reply) => reply.replyTo === message.id)
        );
        assert.ok(question, role + ' received its question');
        if (role === 'COO') return { answer: 'COO: use an accessible product list' };
        await communication.call('reply', {
          questionId: question.id,
          text: role + ' confirmed the required evidence'
        });
        return { answer: 'Consultation completed' };
      }
      if (role === 'PM') {
        if (answerFrom('COO')) return { answer: 'Plan incorporates COO advice' };
        const { message } = await communication.call('send_message', {
          to: 'COO',
          kind: 'question',
          text: 'What scope should we use?'
        });
        assert.equal(
          (await communication.call('wait_for_reply', { questionId: message.id })).status,
          'queued'
        );
        return { answer: 'Waiting for scope' };
      }
      if (role === 'FE') {
        const { message } = await communication.call('send_message', {
          to: 'BE',
          kind: 'question',
          text: 'Does the API support pagination?'
        });
        liveReply = await communication.call('wait_for_reply', {
          questionId: message.id,
          seconds: 3
        });
        assert.equal(liveReply.status, 'answered');
        assert.match(liveReply.reply.text, /page and limit/);
        writeFileSync(join(cwd, 'ui.txt'), 'page limit');
        return { answer: 'UI uses pagination' };
      }
      if (role === 'BE') {
        const question = await until(async () =>
          (await communication.call('read_inbox')).find(
            (message) => message.kind === 'question' && message.from === 'FE'
          )
        );
        await communication.call('reply', {
          questionId: question.id,
          text: 'Yes, page and limit.'
        });
        writeFileSync(join(cwd, 'api.txt'), 'page limit');
        return { answer: 'API uses pagination' };
      }
      const peer = role === 'QA' ? 'Reviewer' : 'QA';
      if (answerFrom(peer)) return { answer: 'PASS\nIndependent evidence verified' };
      await communication.call('send_message', {
        to: peer,
        kind: 'question',
        text: 'Confirm the pagination test evidence for ' + role
      });
      return { answer: 'FAIL\nAwaiting answer' };
    }
  );
  try {
    const mission = company.create({ project, goal: 'Build UI and API' });
    company.start(mission.id);
    const delivered = await until(() => {
      const current = company.get(mission.id);
      return ['Acceptance', 'Blocked'].includes(current.status) ? current : null;
    });
    assert.equal(delivered.status, 'Acceptance', delivered.events.at(-1).message);
    assert.equal(liveReply.status, 'answered');
    assert.deepEqual(
      delivered.collaborations.map(({ role }) => role),
      ['COO', 'Reviewer', 'QA']
    );
    assert.equal(delivered.tasks.find(({ role }) => role === 'FE').runs.length, 1);
    assert.equal(delivered.tasks.find(({ role }) => role === 'BE').runs.length, 1);
    assert.equal(delivered.tasks.find(({ role }) => role === 'Reviewer').runs.length, 2);
    assert.equal(
      delivered.events.filter(
        (event) => event.type === 'agent.communication' && event.detail.kind === 'reply'
      ).length,
      4
    );
    assert.equal(
      calls.some(({ role, consultation }) => role === 'COO' && consultation),
      true
    );
  } finally {
    company.close();
  }
});

test('mailbox scopes messages to the mission and resolves simultaneous waits without deadlock', async () => {
  const mailbox = new AgentMailbox({ record: appendEvent });
  const mission = { id: 'one', tasks: [], events: [] };
  const other = { id: 'two', tasks: [], events: [] };
  const signal = new AbortController().signal;
  const fe = mailbox.open(mission, 'FE', 'fe', signal);
  const be = mailbox.open(mission, 'BE', 'be', signal);
  const separate = mailbox.open(other, 'BE', 'other', signal);
  try {
    const a = fe.call('send_message', { to: 'BE', kind: 'question', text: 'Which API?' }).message;
    const b = be.call('send_message', {
      to: 'FE',
      kind: 'question',
      text: 'Which design?'
    }).message;
    assert.deepEqual(separate.call('read_inbox'), []);
    assert.throws(
      () => separate.call('reply', { questionId: a.id, text: 'Wrong mission' }),
      /not addressed/
    );
    const replies = await Promise.all([
      fe.call('wait_for_reply', { questionId: a.id }),
      be.call('wait_for_reply', { questionId: b.id })
    ]);
    assert.ok(replies.every(({ status }) => status === 'incoming_question'));
    be.call('reply', { questionId: a.id, text: 'API v1' });
    fe.call('reply', { questionId: b.id, text: 'Design A' });
    assert.equal((await fe.call('wait_for_reply', { questionId: a.id })).reply.text, 'API v1');
    fe.close();
    assert.throws(() => fe.call('read_inbox'), /ended/);
  } finally {
    fe.close();
    be.close();
    separate.close();
  }
});

test('MCP subprocess exposes tools and routes real JSON-RPC calls over a run-scoped local socket', async () => {
  const received = [];
  const bridge = await openMailboxBridge({
    call: (name, args) => {
      received.push({ name, args });
      return { ok: true };
    }
  });
  const child = spawn(bridge.command, bridge.args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  });
  const pending = new Map();
  createInterface({ input: child.stdout }).on('line', (line) => {
    const response = JSON.parse(line);
    pending.get(response.id)?.(response);
  });
  let id = 0;
  const request = (method, params) =>
    new Promise((resolve) => {
      pending.set(++id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  try {
    const init = await request('initialize', { protocolVersion: '2024-11-05' });
    assert.equal(init.result.serverInfo.name, 'agent-company-mailbox');
    const catalog = await request('tools/list', {});
    assert.ok(catalog.result.tools.some(({ name }) => name === 'wait_for_reply'));
    const response = await request('tools/call', {
      name: 'send_message',
      arguments: { to: 'QA', kind: 'note', text: 'Hello' }
    });
    assert.deepEqual(JSON.parse(response.result.content[0].text), { ok: true });
    assert.equal(received[0].args.to, 'QA');
    const cliArgs = buildArguments('prompt', true, '', bridge);
    assert.ok(cliArgs.includes('mcp_servers.agent_company.required=true'));
    assert.ok(cliArgs.includes('read-only'));
  } finally {
    child.stdin.end();
    child.kill();
    bridge.close();
  }
});
