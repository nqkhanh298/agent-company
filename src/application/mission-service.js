import {
  createMission,
  isActive,
  canStart,
  startMission,
  interruptMission,
  requestChanges
} from '../domain/mission.js';
import { MissionStatus, MissionAction, TaskStatus } from '../domain/status.js';
import { validateMessage } from '../domain/mission-communication.js';
import { Autonomy, nextOccurrence, priorityValue, Priority } from '../domain/operations.js';
import { projectKey } from '../domain/studio.js';

export class MissionService {
  /**
   * @param {object} dependencies
   * @param {import('./ports.js').MissionRepositoryPort} dependencies.repository
   * @param {import('./ports.js').MissionWorkspacePort} dependencies.workspace
   * @param {import('./mission-events.js').MissionEvents} dependencies.events
   * @param {import('./mission-scheduler.js').MissionScheduler} dependencies.scheduler
   * @param {import('./studio-service.js').StudioService} dependencies.studio
   */
  constructor({ repository, workspace, events, scheduler, studio, dispatcher }) {
    this.repository = repository;
    this.workspace = workspace;
    this.events = events;
    this.scheduler = scheduler;
    this.studio = studio;
    this.dispatcher = dispatcher;
    this.activeMissions = new Map();
    this.hostChecks = new Map();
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
      const lastHost = mission.events.findLast((event) =>
        ['host.started', 'host.verified', 'host.failed'].includes(event.type)
      );
      if (lastHost?.type === 'host.started') {
        mission.hostEvidence.ok = false;
        mission.hostEvidence.error = 'Host check interrupted. Retry from COO.';
        this.events.record(mission, 'host.failed', mission.hostEvidence.error, {
          detail: mission.hostEvidence
        });
      }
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
  create(input, previousMissionId = null) {
    const mission = createMission(input, this.studio.template(input.templateId));
    if (previousMissionId) mission.previousMissionId = previousMissionId;
    this.studio.assignProfiles(mission);
    this.events.record(
      mission,
      'mission.planned',
      mission.autonomy === Autonomy.SUPERVISED
        ? 'COO đã chọn đội; cần CEO duyệt kế hoạch.'
        : 'COO đã chọn đội theo cấu hình tự chủ.'
    );
    return mission.autonomy === Autonomy.SUPERVISED ? mission : this.start(mission.id);
  }

  communicate(id, input) {
    if (this.hostChecks.has(id)) throw Error('Host checks are running');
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

    if (this.hostChecks.has(id)) throw Error('Host checks are running');
    if (this.executive?.planning.has(id) || mission.planPending)
      throw Error('Hãy hoàn tất lập kế hoạch trong bảng COO.');
    if (mission.clarification) throw Error(mission.clarification);
    if (!canStart(mission) || this.activeMissions.has(id)) {
      throw new Error('Cannot start');
    }
    const future = mission.scheduledFor && Date.parse(mission.scheduledFor) > Date.now();
    if (future || this.projectBusy(mission)) {
      mission.status = future ? MissionStatus.SCHEDULED : MissionStatus.QUEUED;
      this.events.record(
        mission,
        'mission.queued',
        future ? 'Execution scheduled' : 'Waiting for the project'
      );
      return mission;
    }
    return this.launch(mission);
  }

  projectBusy(mission) {
    return this.list().some(
      (other) =>
        other.id !== mission.id &&
        [MissionStatus.RUNNING, MissionStatus.CANCELLING, MissionStatus.ACCEPTANCE].includes(
          other.status
        ) &&
        projectKey(other.project) === projectKey(mission.project)
    );
  }

  launch(mission) {
    try {
      this.studio.assignProfiles(mission);
      if (mission.snapshotPending) {
        this.workspace.initialize(mission);
        mission.snapshotPending = false;
      }
      startMission(mission);
    } catch (error) {
      mission.status = MissionStatus.BLOCKED;
      this.events.record(mission, 'mission.stopped', error.message);
      return mission;
    }
    const controller = new AbortController();
    this.activeMissions.set(mission.id, { controller, mission });
    this.events.record(
      mission,
      'mission.started',
      mission.autonomy && mission.autonomy !== Autonomy.SUPERVISED
        ? 'Execution authorized by autonomy mode'
        : 'CEO approved execution'
    );

    void this.execute(mission, controller);
    return mission;
  }

  tick(now = Date.now()) {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const missions = this.list();
      for (const mission of missions) {
        if (
          mission.status !== MissionStatus.ACCEPTED ||
          !mission.recurrence ||
          missions.some((candidate) => candidate.previousMissionId === mission.id)
        )
          continue;
        try {
          this.create(
            {
              project: mission.project,
              goal: mission.goal,
              constraints: mission.constraints,
              autonomy: mission.autonomy,
              priority: mission.priority,
              recurrence: mission.recurrence,
              browserCheck: mission.browserCheck,
              browserText: mission.browserText,
              templateId: mission.teamTemplate?.id,
              scheduledFor: nextOccurrence(mission, now)
            },
            mission.id
          );
        } catch (error) {
          const last = mission.events.at(-1);
          if (last?.type !== 'schedule.failed' || last.message !== error.message)
            this.events.record(mission, 'schedule.failed', error.message);
        }
      }
      const pending = this.list()
        .filter(
          (mission) =>
            [MissionStatus.SCHEDULED, MissionStatus.QUEUED].includes(mission.status) &&
            (!mission.scheduledFor || Date.parse(mission.scheduledFor) <= now)
        )
        .reverse()
        .sort((a, b) => priorityValue(b) - priorityValue(a));
      for (const mission of pending) {
        if (this.projectBusy(mission)) {
          if (mission.status !== MissionStatus.QUEUED) {
            mission.status = MissionStatus.QUEUED;
            this.events.record(mission, 'mission.queued', 'Waiting for the project');
          }
        } else {
          this.launch(mission);
        }
      }
    } finally {
      this.ticking = false;
    }
  }

  async execute(mission, controller) {
    try {
      await this.scheduler.execute(mission, controller.signal);
      if (
        !mission.browserCheck &&
        !mission.hostCheckRequired &&
        mission.autonomy === Autonomy.AUTONOMOUS &&
        mission.status === MissionStatus.ACCEPTANCE &&
        !controller.signal.aborted
      ) {
        try {
          this.approve(mission);
          this.events.record(
            mission,
            'ceo.approve',
            'Published after independent review under authorized autonomous mode'
          );
        } catch (error) {
          this.events.record(mission, 'publication.failed', error.message);
        }
      }
    } catch (error) {
      mission.status = this.activeMissions.get(mission.id)?.pausing
        ? MissionStatus.PAUSED
        : controller.signal.aborted
          ? MissionStatus.CANCELLED
          : MissionStatus.BLOCKED;
      this.events.record(mission, 'mission.stopped', error.message);
    } finally {
      this.activeMissions.delete(mission.id);
      if (mission.autoReplan && mission.status === MissionStatus.BLOCKED) {
        void this.executive
          .adapt(mission)
          .catch((error) => console.warn('COO replan skipped:', error.message));
      }
      try {
        this.tick();
      } catch (error) {
        console.error('Company scheduling failed:', error.message);
      }
    }
  }

  cancel(id) {
    const active = this.activeMissions.get(id);
    if (!active) {
      const mission = this.get(id);
      if (
        !canStart(mission) &&
        ![MissionStatus.SCHEDULED, MissionStatus.QUEUED, MissionStatus.ACCEPTANCE].includes(
          mission.status
        )
      )
        throw new Error('Action unavailable in current status');
      mission.status = MissionStatus.CANCELLED;
      this.events.record(mission, 'mission.stopped', 'CEO cancelled the mission.');
      this.tick();
      return mission;
    }

    active.pausing = false;
    active.mission.status = MissionStatus.CANCELLING;
    this.events.record(active.mission, 'mission.cancelling', 'Stopping active runs');
    active.controller.abort();
    return active.mission;
  }

  approve(mission) {
    this.requireStatus(mission, MissionStatus.ACCEPTANCE);
    if (
      mission.browserCheck &&
      (!mission.evidence?.ok || mission.evidence.version !== this.workspace.fingerprint(mission))
    )
      throw Error('Browser evidence expired');
    this.scheduler.requireHostEvidence(mission);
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

  async hostCheck(id) {
    const mission = this.get(id);
    if (
      !canStart(mission) ||
      mission.snapshotPending ||
      this.activeMissions.has(id) ||
      this.hostChecks.has(id) ||
      this.executive?.planning.has(id)
    )
      throw Error('Pause the mission before host checks');
    mission.hostCheckRequired = true;
    const reviewers = mission.tasks.filter((task) => ['QA', 'Reviewer'].includes(task.role));
    if (!reviewers.length) throw Error('Independent reviewer required');
    const unfinished = mission.tasks.some(
      (task) => !['QA', 'Reviewer'].includes(task.role) && task.status !== TaskStatus.DONE
    );
    if (unfinished) {
      this.events.record(
        mission,
        'host.required',
        'Implementation must finish before host checks. Resume the mission to reach the verification boundary.'
      );
      return mission;
    }
    for (const task of reviewers) task.status = TaskStatus.BACKLOG;
    const version = this.workspace.fingerprint(mission);
    const controller = new AbortController();
    this.hostChecks.set(id, controller);
    try {
      const evidence = { version, ok: false, results: [], time: new Date().toISOString() };
      mission.hostEvidence = evidence;
      mission.status = MissionStatus.BLOCKED;
      this.events.record(mission, 'host.started', 'Host checks running');
      try {
        evidence.results = await this.workspace.hostCheck(mission, controller.signal);
        if (version !== this.workspace.fingerprint(mission))
          throw Error('Artifact changed during checks');
        evidence.ok =
          evidence.results.length >= 4 && evidence.results.every((result) => result.code === 0);
        if (!evidence.ok) evidence.error = 'Host check failed';
      } catch (error) {
        evidence.error = error.message;
      }
      this.events.record(
        mission,
        evidence.ok ? 'host.verified' : 'host.failed',
        evidence.ok ? 'Host verification passed for current artifact' : evidence.error,
        { detail: evidence }
      );
      return mission;
    } finally {
      this.hostChecks.delete(id);
    }
  }
  action(id, action, feedback) {
    if (action === 'host-stop') {
      const controller = this.hostChecks.get(id);
      if (!controller) throw Error('Host checks are not running');
      controller.abort();
      return this.get(id);
    }
    if (this.hostChecks.has(id)) throw Error('Host checks are running');
    if (action === 'host-check') return this.hostCheck(id);
    if (action === 'host-repair') {
      const mission = this.get(id);
      if (!canStart(mission) || !mission.hostEvidence || mission.hostEvidence.ok)
        throw Error('No failed host evidence');
      mission.feedback = JSON.stringify(mission.hostEvidence);
      for (const task of mission.tasks) if (task.role !== 'PM') task.status = TaskStatus.BACKLOG;
      this.events.record(mission, 'host.repair', 'CEO requested repair from failed host checks');
      return mission;
    }
    if (action === 'pause') {
      const active = this.activeMissions.get(id);
      if (!active || active.controller.signal.aborted) throw Error('Mission is not running');
      active.pausing = true;
      active.mission.status = MissionStatus.CANCELLING;
      this.events.record(active.mission, 'ceo.pause', 'CEO yêu cầu tạm dừng');
      active.controller.abort();
      return active.mission;
    }
    if (action === 'browser') {
      const mission = this.get(id);
      if (!canStart(mission)) throw Error('Cannot enable Chrome here');
      mission.browserCheck = true;
      mission.evidence = null;
      for (const task of mission.tasks)
        if (['QA', 'Reviewer'].includes(task.role)) task.status = 'Backlog';
      this.events.record(mission, 'ceo.browser', 'Chrome · Desktop + Mobile');
      return mission;
    }
    if (action === MissionAction.START) return this.start(id);
    if (action === MissionAction.CANCEL) return this.cancel(id);
    if (action === 'priority') {
      if (!Object.hasOwn(Priority, feedback)) throw new Error('Invalid priority');
      const mission = this.activeMissions.get(id)?.mission || this.get(id);
      if ([MissionStatus.ACCEPTED, MissionStatus.CANCELLED].includes(mission.status))
        throw new Error('Mission is closed');
      mission.priority = feedback;
      this.events.record(mission, 'mission.priority', feedback);
      this.tick();
      return mission;
    }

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
    this.tick();
    return mission;
  }

  requireStatus(mission, expectedStatus) {
    if (mission.status !== expectedStatus) throw new Error('Action unavailable in current status');
  }

  close() {
    this.repository.close();
  }
}
