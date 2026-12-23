import { randomUUID } from 'node:crypto';
import { plan, validate } from './swarm-plan.js';
import { MissionStatus, TaskStatus, RunStatus } from './status.js';
import { missionOptions } from './operations.js';

/**
 * @typedef {object} MissionInput
 * @property {string} project Absolute project directory.
 * @property {string} goal
 * @property {string} [constraints]
 */

/**
 * @typedef {object} Run
 * @property {string} id
 * @property {string} status
 * @property {string} started ISO timestamp.
 * @property {string} [finished]
 * @property {string} [answer]
 * @property {object|null} [usage]
 * @property {import('./studio.js').SpecialistProfile} [profile] Profile used during execution.
 * @property {string[]} [memoryIds] Scoped memory references used in the prompt.
 * @property {string[]} [files]
 */

/**
 * @typedef {object} Task
 * @property {string} id
 * @property {string} role
 * @property {string} title
 * @property {string} reason
 * @property {string[]} dependencies
 * @property {string} status
 * @property {Run[]} runs
 * @property {number} index
 * @property {import('./studio.js').SpecialistProfile} [profile] Assigned profile snapshot.
 */

/**
 * @typedef {object} MissionEvent
 * @property {string} id
 * @property {number} sequence
 * @property {string} time
 * @property {string} type
 * @property {string} message
 * @property {string} [taskId]
 * @property {string} [runId]
 * @property {object} [detail]
 * @property {{status: string, tasks: {id: string, status: string}[]}} [state] Replay snapshot.
 */

/**
 * @typedef {object} FileChange
 * @property {string} file
 * @property {'Added'|'Modified'|'Deleted'} type
 * @property {string} [beforeHash]
 * @property {string} [afterHash]
 * @property {string|null} before
 * @property {string|null} after
 */

/**
 * Persisted Phase 1 data shape shared by application, repository and HTTP.
 * @typedef {object} Mission
 * @property {string} id
 * @property {string} project
 * @property {string} goal
 * @property {string} constraints
 * @property {string} status
 * @property {Task[]} tasks
 * @property {MissionEvent[]} events
 * @property {Record<string, string>} base
 * @property {string[]} files
 * @property {number} attempts
 * @property {string} [feedback]
 * @property {FileChange[]} [report]
 * @property {number} [decisionVersion] Latest CEO scope decision.
 * @property {number} [appliedDecisionVersion] Decision version applied at a scheduler boundary.
 */

const STARTABLE_STATUSES = [
  MissionStatus.AWAITING_APPROVAL,
  MissionStatus.BLOCKED,
  MissionStatus.CHANGES_REQUESTED,
  MissionStatus.PAUSED
];

/**
 * @param {MissionInput} input
 * @returns {Mission}
 */
export function createMission(input, template = null) {
  const { project, goal, constraints = '' } = input;
  if (typeof goal !== 'string' || !goal.trim() || typeof project !== 'string') {
    throw new Error('Project and goal required');
  }

  if (input.aiPlan === true && input.autonomy && input.autonomy !== 'supervised')
    throw Error('AI planning requires supervised mode');
  const tasks = plan(goal, template?.roles);
  validate(tasks);

  return {
    id: randomUUID(),
    project,
    planPending: input.aiPlan === true,
    autoReplan: input.aiPlan === true,
    browserCheck: input.browserCheck === true,
    browserText: String(input.browserText || '')
      .trim()
      .slice(0, 200),
    goal,
    constraints,
    ...missionOptions(input),
    createdAt: new Date().toISOString(),
    teamTemplate: template,
    snapshotPending: true,
    status: MissionStatus.AWAITING_APPROVAL,
    tasks,
    events: [],
    base: {},
    files: [],
    attempts: 0
  };
}

/** @param {Mission} mission */
export function isActive(mission) {
  return [MissionStatus.RUNNING, MissionStatus.CANCELLING].includes(mission.status);
}

/** @param {Mission} mission */
export function canStart(mission) {
  return STARTABLE_STATUSES.includes(mission.status);
}

/** @param {Mission} mission */
export function startMission(mission) {
  validate(mission.tasks);
  mission.status = MissionStatus.RUNNING;

  for (const task of mission.tasks) {
    if (task.status !== TaskStatus.DONE) task.status = TaskStatus.BACKLOG;
  }
}

/** @param {Mission} mission */
export function interruptMission(mission) {
  mission.status = MissionStatus.PAUSED;
  for (const task of [...mission.tasks, ...(mission.collaborations || [])]) {
    if (task.status !== TaskStatus.WORKING) continue;
    task.status = TaskStatus.BLOCKED;

    const run = task.runs.at(-1);
    if (run) run.status = RunStatus.INTERRUPTED;
  }
}

/**
 * @param {Mission} mission
 * @param {string} feedback
 */
export function requestChanges(mission, feedback) {
  if (!feedback?.trim()) throw new Error('Feedback required');

  mission.feedback = feedback;
  mission.status = MissionStatus.CHANGES_REQUESTED;
  for (const task of mission.tasks) task.status = TaskStatus.BACKLOG;
}

/**
 * @param {Mission} mission
 * @param {Task} task
 * @returns {Run}
 */
export function createRun(mission, task) {
  const run = {
    id: randomUUID(),
    status: RunStatus.WORKING,
    started: new Date().toISOString()
  };

  task.runs.push(run);
  task.status = TaskStatus.WORKING;
  mission.attempts += 1;
  return run;
}

/**
 * @param {Mission} mission
 * @param {string} type
 * @param {string} message
 * @param {Partial<MissionEvent>} details
 * @returns {MissionEvent}
 */
export function appendEvent(mission, type, message, details = {}) {
  const event = {
    id: randomUUID(),
    sequence: mission.events.length + 1,
    time: new Date().toISOString(),
    type,
    message,
    state: {
      status: mission.status,
      tasks: mission.tasks.map(({ id, status }) => ({ id, status }))
    },
    ...details
  };

  mission.events.push(event);
  return event;
}
