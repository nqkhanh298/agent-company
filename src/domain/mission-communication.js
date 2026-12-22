import { MissionStatus, TaskStatus } from './status.js';

export function validateMessage(mission, input) {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  const channel = input.channel;
  const kind = input.kind || 'message';

  if (!text || text.length > 4000) throw new Error('Message must contain 1–4000 characters');
  const validChannel =
    ['project', 'meeting'].includes(channel) ||
    mission.tasks.some((task) => channel === 'dm:' + task.id);
  if (!validChannel) throw new Error('Unknown channel');
  if (!['message', 'decision'].includes(kind)) throw new Error('Unknown message type');
  if (kind === 'decision' && channel.startsWith('dm:')) {
    throw new Error('Decisions must be posted to the project or meeting');
  }
  if (
    kind === 'decision' &&
    [MissionStatus.ACCEPTED, MissionStatus.CANCELLED, MissionStatus.CANCELLING].includes(
      mission.status
    )
  ) {
    throw new Error('Create a new mission to change the scope');
  }
  return { text, channel, kind };
}

export function applyPendingDecision(mission) {
  const version = mission.decisionVersion || 0;
  if (version <= (mission.appliedDecisionVersion || 0)) return false;

  for (const task of mission.tasks) task.status = TaskStatus.BACKLOG;
  mission.appliedDecisionVersion = version;
  return true;
}

export function getTaskMessages(mission, task) {
  return mission.events
    .filter((event) => ['communication.message', 'communication.decision'].includes(event.type))
    .filter((event) => ['project', 'meeting', 'dm:' + task.id].includes(event.detail?.channel))
    .map((event) => {
      const version = event.detail.version ? ' · decision v' + event.detail.version : '';
      return 'CEO [' + event.detail.channel + version + ']: ' + event.message;
    })
    .join('\n');
}
