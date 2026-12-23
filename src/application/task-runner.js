import { createRun } from '../domain/mission.js';
import { isReadOnlyRole, isReviewRole } from '../domain/agents.js';
import { TaskStatus, RunStatus } from '../domain/status.js';
import { buildTaskPrompt } from './task-prompt.js';

export class TaskRunner {
  /**
   * @param {object} dependencies
   * @param {import('./ports.js').MissionWorkspacePort} dependencies.workspace
   * @param {import('./ports.js').AgentRuntime} dependencies.runtime
   * @param {import('./mission-events.js').MissionEvents} dependencies.events
   * @param {import('./studio-service.js').StudioService} dependencies.studio
   */
  constructor({ workspace, runtime, events, studio }) {
    this.workspace = workspace;
    this.runtime = runtime;
    this.events = events;
    this.studio = studio;
  }

  /**
   * @param {import('../domain/mission.js').Mission} mission
   * @param {import('../domain/mission.js').Task} task
   * @param {AbortSignal} signal
   */
  async run(mission, task, signal) {
    const run = createRun(mission, task);
    run.profile = task.profile;
    const memories = this.studio?.memoriesFor(mission, task) || [];
    run.memoryIds = memories.map(({ id }) => id);
    const details = { taskId: task.id, runId: run.id };
    const readonly = isReadOnlyRole(task.role);

    try {
      const workspace = this.workspace.createRunWorkspace(mission, run.id);
      const handoffFrom = [...mission.events]
        .reverse()
        .find(
          (event) => event.type === 'run.completed' && task.dependencies.includes(event.taskId)
        )?.taskId;
      this.events.record(mission, 'run.started', task.role + ' started', {
        ...details,
        detail: { handoffFrom }
      });

      const result = await this.runtime({
        cwd: workspace.directory,
        prompt: buildTaskPrompt(mission, task, memories),
        model: task.profile?.model,
        runtime: task.profile?.runtime || 'codex',
        readonly,
        signal,
        onEvent: (event) => {
          if (event.usage) run.usage = event.usage;
          if (Number.isFinite(event.providerCost)) run.providerCost = event.providerCost;
          const message = event.type + (event.item ? ' · ' + event.item : '');
          this.events.record(mission, 'runtime.event', message, { ...details, detail: event });
        }
      });

      if (signal.aborted) throw new Error('Cancelled');

      Object.assign(run, result);
      if (readonly) this.workspace.verifyReadOnly(workspace);
      run.files = readonly ? [] : this.workspace.integrateRun(mission, workspace);

      const needsRepair = isReviewRole(task.role) && !/^PASS(?:\r?\n|$)/.test(result.answer.trim());
      task.status = needsRepair ? TaskStatus.REVIEW : TaskStatus.DONE;
      run.status = task.status;
      this.events.record(mission, 'run.completed', result.answer, details);
    } catch (error) {
      run.status = RunStatus.BLOCKED;
      task.status = TaskStatus.BLOCKED;
      this.events.record(mission, 'run.failed', error.message, details);
      throw error;
    } finally {
      run.finished = new Date().toISOString();
      this.events.record(mission, 'run.finished', run.status, details);
    }
  }
}
