import { AgentRole, isImplementationRole } from './agents.js';
import { specialistRoles, boundedText } from './studio.js';

export const Autonomy = Object.freeze({
  SUPERVISED: 'supervised',
  SEMI: 'semi',
  AUTONOMOUS: 'autonomous'
});

export const Priority = Object.freeze({ low: 0, normal: 1, high: 2 });
export const Recurrence = Object.freeze({ daily: 86_400_000, weekly: 604_800_000 });

export function missionOptions(input) {
  const autonomy = input.autonomy || Autonomy.SUPERVISED;
  const priority = input.priority || 'normal';
  const recurrence = input.recurrence || '';
  if (!Object.values(Autonomy).includes(autonomy)) throw new Error('Invalid autonomy mode');
  if (!Object.hasOwn(Priority, priority)) throw new Error('Invalid priority');
  if (recurrence && !Object.hasOwn(Recurrence, recurrence)) throw new Error('Invalid recurrence');
  let scheduledFor = null;
  if (input.scheduledFor) {
    const time = Date.parse(input.scheduledFor);
    if (!Number.isFinite(time)) throw new Error('Invalid scheduled time');
    scheduledFor = new Date(time).toISOString();
  }
  return { autonomy, priority, recurrence, scheduledFor };
}

export function priorityValue(mission) {
  return Priority[mission.priority] ?? Priority.normal;
}

export function nextOccurrence(mission, now) {
  const interval = Recurrence[mission.recurrence];
  const anchor = Date.parse(mission.scheduledFor || mission.createdAt);
  const next = anchor + Math.max(1, Math.floor((now - anchor) / interval) + 1) * interval;
  return new Date(next).toISOString();
}

const fullTeam = [...specialistRoles];
const { PM, BE, QA, REVIEWER } = AgentRole;

export const builtInTemplates = [
  {
    id: 'web',
    name: 'Web Development',
    roles: fullTeam,
    profiles: {},
    guidance:
      'Coordinate API contracts, accessibility, responsive interfaces, integration and regression tests.'
  },
  {
    id: 'game',
    name: 'Game Development',
    roles: fullTeam,
    profiles: {},
    guidance:
      'Coordinate gameplay rules, controls, rendering, state transitions and reproducible play tests.'
  },
  {
    id: 'research',
    name: 'Research',
    roles: [PM, BE, QA, REVIEWER],
    profiles: {},
    guidance:
      'Define the research question, produce reproducible artifacts and independently verify sources and findings.'
  },
  {
    id: 'devops',
    name: 'DevOps',
    roles: [PM, BE, QA, REVIEWER],
    profiles: {},
    guidance:
      'Define infrastructure changes, validate configuration and rollback, and keep changes in versioned project files.'
  }
];

export function validateTemplate(input, profiles) {
  if (!Array.isArray(input.roles) || input.roles.some((role) => !specialistRoles.includes(role))) {
    throw new Error('Invalid team roles');
  }
  const roles = specialistRoles.filter((role) => input.roles.includes(role));
  if (!roles.some(isImplementationRole) || !roles.includes(REVIEWER)) {
    throw new Error('A team needs an implementer and an independent reviewer');
  }
  const selection = {};
  for (const role of roles) {
    const id = input.profiles?.[role];
    if (!id) continue;
    if (!profiles.some((profile) => profile.id === id && profile.role === role)) {
      throw new Error('Invalid team profile');
    }
    selection[role] = id;
  }
  return {
    name: boundedText(input.name, 80, true),
    roles,
    profiles: selection,
    guidance: boundedText(input.guidance || '', 4000)
  };
}
