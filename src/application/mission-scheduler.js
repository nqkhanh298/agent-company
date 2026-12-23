import { MissionStatus, TaskStatus } from '../domain/status.js';
import { AgentRole } from '../domain/agents.js';
import { applyPendingDecision } from '../domain/mission-communication.js';
import { pendingQuestions } from '../domain/agent-communication.js';

const MAX_PARALLEL_RUNS = 2;

export class MissionScheduler {
  /**
   * @param {object} dependencies
   * @param {import('./task-runner.js').TaskRunner} dependencies.taskRunner
   * @param {import('./ports.js').MissionWorkspacePort} dependencies.workspace
   * @param {import('./mission-events.js').MissionEvents} dependencies.events
   */
  constructor({ taskRunner, workspace, events, dispatcher, mailbox }) {
    this.taskRunner = taskRunner;
    this.workspace = workspace;
    this.events = events;
    this.dispatcher = dispatcher;
    this.mailbox = mailbox;
  }

  async execute(mission, signal) {
    while (!signal.aborted) {
      if (applyPendingDecision(mission)) {
        this.events.record(
          mission,
          'decision.applied',
          'CEO decision applied to the next execution batch.',
          {
            detail: { version: mission.appliedDecisionVersion }
          }
        );
      }
      await this.resolveConversations(mission, signal);
      if (signal.aborted) break;
      const pending = mission.tasks.filter((task) => task.status !== TaskStatus.DONE);

      if (pending.length === 0) {
        this.deliver(mission);
        return;
      }

      const ready = this.getReadyTasks(mission, pending);
      if (ready.length === 0) {
        throw new Error('No ready task. Check task dependencies and blocked tasks.');
      }
      this.events.record(mission, 'batch.ready', 'Tasks ready for company dispatch', {
        detail: { tasks: ready.map(({ id }) => id) }
      });
      const results = await Promise.allSettled(
        ready.map((task) =>
          this.dispatcher.run(mission, task, signal, () =>
            this.taskRunner.run(mission, task, signal)
          )
        )
      );

      if (signal.aborted) break;

      const failures = results.filter((result) => result.status === 'rejected');
      if (failures.length > 0) {
        throw new Error(failures.map((result) => result.reason.message).join(' | '));
      }
      await this.resolveConversations(mission, signal);
      if (signal.aborted) break;

      const rejected = ready.find((task) => task.status === TaskStatus.REVIEW);
      if (rejected) this.scheduleRepair(mission, rejected);
    }

    throw new Error('Cancelled');
  }

  async resolveConversations(mission, signal) {
    for (const question of pendingQuestions(mission)) {
      if (signal.aborted) return;
      if (!pendingQuestions(mission).some(({ id }) => id === question.id)) continue;
      const member = { id: question.detail.to, role: question.detail.to };
      await this.dispatcher.run(mission, member, signal, () =>
        this.taskRunner.consult(mission, question, signal)
      );
    }
    this.mailbox.applyReplies(mission);
  }

  getReadyTasks(mission, pending) {
    const completed = new Set(
      mission.tasks.filter((task) => task.status === TaskStatus.DONE).map((task) => task.id)
    );

    for (const task of pending) {
      if (task.dependencies.every((id) => completed.has(id))) {
        task.status = TaskStatus.READY;
      }
    }

    return pending.filter((task) => task.status === TaskStatus.READY).slice(0, MAX_PARALLEL_RUNS);
  }

  scheduleRepair(mission, rejected) {
    mission.feedback = rejected.runs.at(-1).answer;
    const artifactVersion = this.workspace.fingerprint(mission);
    const decisionVersion = mission.appliedDecisionVersion || 0;
    const previousFailure = mission.events
      .slice()
      .reverse()
      .find((event) => event.type === 'review.changes_requested' && event.taskId === rejected.id);
    const previousStart = mission.events
      .slice()
      .reverse()
      .find((event) => event.type === 'mission.started');
    const stalled =
      previousFailure &&
      previousFailure.sequence > (previousStart?.sequence || 0) &&
      previousFailure.detail?.artifactVersion === artifactVersion &&
      previousFailure.detail?.decisionVersion === decisionVersion;

    if (stalled) {
      rejected.status = TaskStatus.BLOCKED;
      this.events.record(mission, 'review.changes_requested', mission.feedback, {
        taskId: rejected.id,
        detail: { artifactVersion, decisionVersion }
      });
      throw new Error(
        'Repair stalled: ' +
          rejected.role +
          ' rejected the same integrated files again. Check the review feedback and team assignments.'
      );
    }
    for (const task of mission.tasks) {
      if (task.role !== AgentRole.PM) task.status = TaskStatus.BACKLOG;
    }

    this.events.record(mission, 'review.changes_requested', mission.feedback, {
      taskId: rejected.id,
      detail: { artifactVersion, decisionVersion }
    });
  }

  deliver(mission) {
    mission.status = MissionStatus.ACCEPTANCE;
    mission.report = this.workspace.report(mission);
    mission.files = mission.report.map((entry) => entry.file);
    this.events.record(
      mission,
      'mission.delivered',
      'Independent review passed. CEO acceptance required.'
    );
  }
}
