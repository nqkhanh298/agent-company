import { setTimeout as delay } from 'node:timers/promises';
import {
  AGENT_MESSAGE,
  memberRoles,
  conversationFor,
  pendingQuestions,
  responseTo,
  affectedTasks
} from '../domain/agent-communication.js';
import { isImplementationRole } from '../domain/agents.js';
import { TaskStatus } from '../domain/status.js';

const publicMessage = ({ id, message, detail }) => ({ id, text: message, ...detail });

function textValue(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4000)
    throw new Error('Message must contain 1–4000 characters');
  return value.trim();
}

export class AgentMailbox {
  constructor(events) {
    this.events = events;
    this.active = new Map();
  }

  key(mission, role) {
    return mission.id + ':' + role;
  }

  open(mission, role, runId, signal, consultation = false) {
    const key = this.key(mission, role);
    if (this.active.has(key)) throw new Error('Member already has an active mailbox');
    const session = { mission, role, runId, signal, consultation, closed: false };
    this.active.set(key, session);
    return {
      call: (name, args) => this.call(session, name, args ?? {}),
      close: () => {
        session.closed = true;
        if (this.active.get(key) === session) this.active.delete(key);
      }
    };
  }

  ensureOpen(session) {
    if (session.closed || session.signal?.aborted) throw new Error('Agent run has ended');
  }

  record(session, to, kind, text, extra = {}) {
    return this.events.record(session.mission, AGENT_MESSAGE, text, {
      taskId: session.role,
      runId: session.runId,
      detail: { from: session.role, to, kind, ...extra }
    });
  }

  send(session, args) {
    const { to, kind = 'note' } = args;
    const text = textValue(args.text);
    if (!memberRoles.includes(to) || to === session.role)
      throw new Error('Choose another company member');
    if (!['note', 'question'].includes(kind)) throw new Error('Invalid message kind');
    if (session.consultation && kind === 'question')
      throw new Error('Consultations answer existing questions; raise further work in the reply');
    const existing = conversationFor(session.mission, session.role).find(
      (message) =>
        kind === 'question' &&
        message.kind === kind &&
        message.from === session.role &&
        message.to === to &&
        message.text === text
    );
    if (existing) {
      const reply = responseTo(session.mission, existing.id);
      return {
        message: existing,
        reply: reply ? this.read(session, [publicMessage(reply)])[0] : null
      };
    }
    const event = this.record(session, to, kind, text);
    return {
      message: publicMessage(event),
      recipientActive: this.active.has(this.key(session.mission, to))
    };
  }

  reply(session, args) {
    const question = session.mission.events.find(
      (event) =>
        event.id === args.questionId &&
        event.type === AGENT_MESSAGE &&
        event.detail.kind === 'question'
    );
    if (!question || question.detail.to !== session.role)
      throw new Error('Question is not addressed to this member');
    const existing = responseTo(session.mission, question.id);
    if (existing) return publicMessage(existing);
    const needsChange = args.needsChange === true;
    if (
      needsChange &&
      (!isImplementationRole(session.role) ||
        !session.mission.tasks.some((task) => task.role === session.role))
    ) {
      throw new Error(
        'Only an assigned implementation specialist can request changes to their own task'
      );
    }
    return publicMessage(
      this.record(session, question.detail.from, 'reply', textValue(args.text), {
        replyTo: question.id,
        needsChange
      })
    );
  }

  read(session, messages) {
    const known = new Set(
      session.mission.events
        .filter((event) => event.type === 'agent.inbox' && event.detail.role === session.role)
        .flatMap((event) => event.detail.ids)
    );
    const ids = messages
      .filter((message) => message.to === session.role && !known.has(message.id))
      .map(({ id }) => id);
    if (ids.length)
      this.events.record(session.mission, 'agent.inbox', session.role + ' read messages', {
        taskId: session.role,
        runId: session.runId,
        detail: { role: session.role, ids }
      });
    return messages;
  }

  async wait(session, args) {
    const question = session.mission.events.find(
      (event) =>
        event.id === args.questionId &&
        event.type === AGENT_MESSAGE &&
        event.detail.kind === 'question'
    );
    if (!question || question.detail.from !== session.role)
      throw new Error('Question was not sent by this member');
    const seconds = Math.max(0, Math.min(20, Number.isFinite(args.seconds) ? args.seconds : 15));
    const until = Date.now() + seconds * 1000;
    while (true) {
      this.ensureOpen(session);
      const reply = responseTo(session.mission, question.id);
      const incoming = pendingQuestions(session.mission)
        .filter(({ detail }) => detail.to === session.role)
        .map(publicMessage);
      if (reply)
        return {
          status: 'answered',
          reply: this.read(session, [publicMessage(reply)])[0],
          incoming: this.read(session, incoming)
        };
      if (incoming.length)
        return { status: 'incoming_question', incoming: this.read(session, incoming) };
      if (!this.active.has(this.key(session.mission, question.detail.to)))
        return {
          status: 'queued',
          message: 'The recipient will be consulted at the next batch boundary.'
        };
      if (Date.now() >= until)
        return {
          status: 'pending',
          message: 'Continue independent work. The question remains queued.'
        };
      await delay(Math.min(250, until - Date.now()));
    }
  }

  call(session, name, args) {
    this.ensureOpen(session);
    switch (name) {
      case 'list_members':
        return memberRoles.map((role) => ({
          role,
          assigned: session.mission.tasks.some((task) => task.role === role),
          active: this.active.has(this.key(session.mission, role))
        }));
      case 'send_message':
        return this.send(session, args);
      case 'read_inbox':
        return this.read(session, conversationFor(session.mission, session.role));
      case 'reply':
        return this.reply(session, args);
      case 'wait_for_reply':
        return this.wait(session, args);
      default:
        throw new Error('Unknown communication tool');
    }
  }

  // A reply missed by a completed run requires another execution turn. Changes
  // requested by the recipient also invalidate downstream acceptance evidence.
  applyReplies(mission) {
    const applied = new Set(
      mission.events
        .filter((event) => event.type === 'agent.followup')
        .map((event) => event.detail.replyId)
    );
    const reads = mission.events.filter((event) => event.type === 'agent.inbox');
    for (const reply of agentMessagesForReplies(mission)) {
      if (applied.has(reply.id)) continue;
      const { from, to, needsChange } = reply.detail;
      const requester = mission.tasks.find((task) => task.role === to);
      const needsFollowup =
        requester &&
        !reads.some((event) => event.detail.role === to && event.detail.ids.includes(reply.id));
      const roles = [...(needsFollowup ? [to] : []), ...(needsChange ? [from] : [])];
      const tasks = [...new Set(roles.flatMap((role) => affectedTasks(mission, role)))];
      for (const task of tasks) task.status = TaskStatus.BACKLOG;
      this.events.record(
        mission,
        'agent.followup',
        tasks.length ? 'Conversation follow-up scheduled' : 'Conversation resolved',
        {
          detail: { replyId: reply.id, tasks: tasks.map(({ id }) => id) }
        }
      );
    }
  }
}

function agentMessagesForReplies(mission) {
  return mission.events.filter(
    (event) => event.type === AGENT_MESSAGE && event.detail.kind === 'reply'
  );
}
