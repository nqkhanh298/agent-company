import { MissionRepository } from './infrastructure/persistence/mission-repository.js';
import { MissionWorkspace } from './infrastructure/workspace/mission-workspace.js';
import { execute } from './infrastructure/runtime/codex-runtime.js';
import { MissionEvents } from './application/mission-events.js';
import { TaskRunner } from './application/task-runner.js';
import { MissionScheduler } from './application/mission-scheduler.js';
import { MissionService } from './application/mission-service.js';

export { agents } from './domain/agents.js';
export { plan, validate } from './domain/swarm-plan.js';

/**
 * Composition root. Dependencies are assembled here so application services
 * can operate with real adapters or isolated test doubles.
 */
function createDependencies(directory, runtime) {
  const repository = new MissionRepository(directory);
  const workspace = new MissionWorkspace(directory);
  const events = new MissionEvents(repository);
  const taskRunner = new TaskRunner({ workspace, runtime, events });
  const scheduler = new MissionScheduler({ taskRunner, workspace, events });

  return { repository, workspace, events, scheduler };
}

/**
 * @param {string} directory
 * @param {import('./application/ports.js').AgentRuntime} runtime
 */
export function createCompany(directory, runtime = execute) {
  return new MissionService(createDependencies(directory, runtime));
}

// Compatibility for Phase 1 scripts that instantiated Company directly.
export class Company extends MissionService {
  constructor(directory, runtime = execute) {
    super(createDependencies(directory, runtime));
  }

  get db() {
    return this.repository.database;
  }

  event(mission, type, message, details) {
    this.events.record(mission, type, message, details);
  }
}
