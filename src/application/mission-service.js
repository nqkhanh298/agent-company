import {
  createMission,
  isActive,
  canStart,
  startMission,
  interruptMission,
  requestChanges
} from '../domain/mission.js';
import { MissionStatus, MissionAction } from '../domain/status.js';
import { validateMessage } from '../domain/mission-communication.js';

export class MissionService {
  /**
   * @param {object} dependencies
   * @param {import('./ports.js').MissionRepositoryPort} dependencies.repository
   * @param {import('./ports.js').MissionWorkspacePort} dependencies.workspace
   * @param {import('./mission-events.js').MissionEvents} dependencies.events
   * @param {import('./mission-scheduler.js').MissionScheduler} dependencies.scheduler
   */
  constructor({ repository, workspace, events, scheduler }) {
    this.repository = repository;
    this.workspace = workspace;
    this.events = events;
    this.scheduler = scheduler;
    this.activeMissions = new Map();
    this.recoverInterruptedMissions();
  }

  list() {
    return this.repository.list();
  }

  get(id) {
    return this.repository.get(id);
  }

  recoverInterruptedMissions() {
    for (const mission of this.list()) {
      if (!isActive(mission)) continue;

      interruptMission(mission);
      this.events.record(
        mission,
        'mission.interrupted',
        'Previous process stopped. Verify outstanding processes before retry.'
      );
    }
  }

  /** @param {import('../domain/mission.js').MissionInput} input */
  create(input) {
    const mission = createMission(input);
    this.workspace.initialize(mission);
    this.events.record(mission, 'mission.planned', 'COO đã chọn đội; cần CEO duyệt kế hoạch.');
    return mission;
  }

  communicate(id, input) {
    const mission = this.activeMissions.get(id)?.mission || this.get(id);
    const { text, channel, kind } = validateMessage(mission, input);
    const detail = { channel, author: 'CEO' };

    if (kind === 'decision') {
      mission.decisionVersion = (mission.decisionVersion || 0) + 1;
      detail.version = mission.decisionVersion;
      if (mission.status === MissionStatus.ACCEPTANCE) requestChanges(mission, text);
    }

    this.events.record(mission, 'communication.' + kind, text, { detail });
    return mission;
  }

  start(id) {
    const mission = this.get(id);

    if (!canStart(mission) || this.activeMissions.has(id)) {
      throw new Error('Cannot start');
    }
    startMission(mission);
    const controller = new AbortController();
    this.activeMissions.set(id, { controller, mission });
    this.events.record(mission, 'mission.started', 'CEO approved execution');

    void this.execute(mission, controller);
    return mission;
  }

  async execute(mission, controller) {
    try {
      await this.scheduler.execute(mission, controller.signal);
    } catch (error) {
      mission.status = controller.signal.aborted ? MissionStatus.CANCELLED : MissionStatus.BLOCKED;
      this.events.record(mission, 'mission.stopped', error.message);
    } finally {
      this.activeMissions.delete(mission.id);
    }
  }

  cancel(id) {
    const active = this.activeMissions.get(id);
    if (!active) throw new Error('Action unavailable in current status');

    active.mission.status = MissionStatus.CANCELLING;
    this.events.record(active.mission, 'mission.cancelling', 'Stopping active runs');
    active.controller.abort();
    return active.mission;
  }

  approve(mission) {
    this.requireStatus(mission, MissionStatus.ACCEPTANCE);
    this.workspace.publish(mission);
    mission.status = MissionStatus.ACCEPTED;
  }

  continue(mission, goal) {
    this.requireStatus(mission, MissionStatus.ACCEPTED);
    return this.create({
      project: mission.project,
      goal,
      constraints: mission.constraints
    });
  }

  action(id, action, feedback) {
    if (action === MissionAction.START) return this.start(id);
    if (action === MissionAction.CANCEL) return this.cancel(id);

    const mission = this.get(id);

    switch (action) {
      case MissionAction.APPROVE:
        this.approve(mission);
        break;
      case MissionAction.CHANGES:
        this.requireStatus(mission, MissionStatus.ACCEPTANCE);
        requestChanges(mission, feedback);
        break;
      case MissionAction.CONTINUE:
        return this.continue(mission, feedback);
      default:
        throw new Error('Action unavailable in current status');
    }

    this.events.record(mission, 'ceo.' + action, feedback || mission.status);
    return mission;
  }

  requireStatus(mission, expectedStatus) {
    if (mission.status !== expectedStatus) throw new Error('Action unavailable in current status');
  }

  close() {
    this.repository.close();
  }
}
