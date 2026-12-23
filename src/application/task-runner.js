import { createRun } from '../domain/mission.js';
import { isReadOnlyRole, isReviewRole } from '../domain/agents.js';
import { TaskStatus, RunStatus } from '../domain/status.js';
import { buildTaskPrompt } from './task-prompt.js';
import { responseTo } from '../domain/agent-communication.js';

export class TaskRunner {
  /**
   * @param {object} dependencies
   * @param {import('./ports.js').MissionWorkspacePort} dependencies.workspace
   * @param {import('./ports.js').AgentRuntime} dependencies.runtime
   * @param {import('./mission-events.js').MissionEvents} dependencies.events
   * @param {import('./studio-service.js').StudioService} dependencies.studio
   */
  constructor({ workspace, runtime, events, studio, mailbox }) {
    this.workspace = workspace;
    this.runtime = runtime;
    this.events = events;
    this.studio = studio;
    this.mailbox = mailbox;
  }

  /**
   * @param {import('../domain/mission.js').Mission} mission
   * @param {import('../domain/mission.js').Task} task
   * @param {AbortSignal} signal
   */
  async run(mission, task, signal, consultation = null) {
    if (!consultation) this.studio?.organization?.assign(mission, [task]);
    const run = createRun(mission, task);
    run.profile = task.profile;
    run.employeeId = task.employeeId;
    run.employeeSnapshot = task.employeeSnapshot;
    const memories = this.studio?.memoriesFor(mission, task) || [];
    run.memoryIds = memories.map(({ id }) => id);
    const details = { taskId: task.id, runId: run.id };
    const readonly = !!consultation || isReadOnlyRole(task.role);
    let communication;

    try {
      const workspace = this.workspace.createRunWorkspace(mission, run.id);
      const handoffFrom = [...mission.events]
        .reverse()
        .find(
          (event) => event.type === 'run.completed' && task.dependencies.includes(event.taskId)
        )?.taskId;
      this.events.record(mission, 'run.started', task.role + ' started', {
        ...details,
        detail: { handoffFrom, consultation: !!consultation }
      });
      communication = this.mailbox.open(mission, task.role, run.id, signal, !!consultation);
      await communication.call('read_inbox');
      if (signal.aborted) throw new Error('Cancelled');

      const result = await this.runtime({
        cwd: workspace.directory,
        prompt: buildTaskPrompt(mission, task, memories, consultation),
        communication,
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

      if (task.profile?.runtime === 'gemini') {
        result.answer = await this.processDeferredMessages(result.answer, communication);
      }
      Object.assign(run, result);
      if (readonly) this.workspace.verifyReadOnly(workspace);
      run.files = readonly ? [] : this.workspace.integrateRun(mission, workspace);
      if (consultation && !responseTo(mission, consultation.id)) {
        await communication.call('reply', {
          questionId: consultation.id,
          text: result.answer.slice(0, 4000)
        });
      }

      const needsRepair =
        !consultation && isReviewRole(task.role) && !/^PASS(?:\r?\n|$)/.test(result.answer.trim());
      const environmentBlocked = needsRepair && /^BLOCKED(?:\r?\n|$)/.test(result.answer.trim());
      task.status = environmentBlocked
        ? TaskStatus.BLOCKED
        : needsRepair
          ? TaskStatus.REVIEW
          : TaskStatus.DONE;
      if (environmentBlocked) {
        mission.hostCheckRequired = true;
        mission.feedback = result.answer;
        this.events.record(mission, 'review.environment_blocked', result.answer, details);
      }
      run.status = task.status;
      this.events.record(mission, 'run.completed', result.answer, details);
      return run;
    } catch (error) {
      run.status = RunStatus.BLOCKED;
      task.status = TaskStatus.BLOCKED;
      this.events.record(mission, 'run.failed', error.message, details);
      throw error;
    } finally {
      communication?.close();
      run.finished = new Date().toISOString();
      this.events.record(mission, 'run.finished', run.status, details);
    }
  }

  async processDeferredMessages(answer, communication) {
    const content = [];
    for (const line of answer.split(/\r?\n/)) {
      const match = line.match(/^(AGENT_MESSAGE|AGENT_REPLY)\s+(.+)$/);
      if (!match) content.push(line);
      else
        await communication.call(
          match[1] === 'AGENT_MESSAGE' ? 'send_message' : 'reply',
          JSON.parse(match[2])
        );
    }
    return content.join('\n').trim() || 'Agent communication sent.';
  }

  async consult(mission, question, signal) {
    const role = question.detail.to;
    const assigned = mission.tasks.find((task) => task.role === role);
    const { active, profiles } = this.studio.profileState();
    const profile = assigned?.profile ||
      profiles.find(({ id }) => id === active[role]) || { name: role, runtime: 'codex' };
    const task = {
      id: role,
      role,
      title: 'Answer colleague question',
      reason: 'Agent consultation',
      dependencies: [],
      status: TaskStatus.READY,
      runs: [],
      profile,
      employeeId: assigned?.employeeId,
      employeeSnapshot: assigned?.employeeSnapshot
    };
    (mission.collaborations ||= []).push(task);
    return this.run(mission, task, signal, question);
  }
}
