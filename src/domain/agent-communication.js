import { agents } from './agents.js';

export const memberRoles = agents.map(([role]) => role);
export const AGENT_MESSAGE = 'agent.communication';

export function agentMessages(mission) {
  return mission.events.filter((event) => event.type === AGENT_MESSAGE);
}

export function conversationFor(mission, role) {
  return agentMessages(mission)
    .filter(({ detail }) => detail.from === role || detail.to === role)
    .map(({ id, message, detail }) => ({ id, text: message, ...detail }));
}

export function pendingQuestions(mission) {
  const messages = agentMessages(mission);
  const answered = new Set(
    messages.filter(({ detail }) => detail.kind === 'reply').map(({ detail }) => detail.replyTo)
  );
  return messages.filter(({ id, detail }) => detail.kind === 'question' && !answered.has(id));
}

export function responseTo(mission, questionId) {
  return agentMessages(mission).find(
    ({ detail }) => detail.kind === 'reply' && detail.replyTo === questionId
  );
}

export function affectedTasks(mission, role) {
  const affected = new Set(mission.tasks.filter((task) => task.role === role).map(({ id }) => id));
  for (let changed = true; changed; ) {
    changed = false;
    for (const task of mission.tasks) {
      if (!affected.has(task.id) && task.dependencies.some((id) => affected.has(id))) {
        affected.add(task.id);
        changed = true;
      }
    }
  }
  return mission.tasks.filter(({ id }) => affected.has(id));
}
