import { OrganizationService } from './application/organization-service.js';
import { OrganizationRepository } from './infrastructure/persistence/organization-repository.js';
import { ExecutiveService } from './application/executive-service.js';
import { MissionRepository } from './infrastructure/persistence/mission-repository.js';
import { MissionWorkspace } from './infrastructure/workspace/mission-workspace.js';
import { execute } from './infrastructure/runtime/runtime-router.js';
import { MissionEvents } from './application/mission-events.js';
import { TaskRunner } from './application/task-runner.js';
import { MissionScheduler } from './application/mission-scheduler.js';
import { MissionService } from './application/mission-service.js';
import { StudioRepository } from './infrastructure/persistence/studio-repository.js';
import { StudioService } from './application/studio-service.js';
import { CompanyDispatcher } from './application/company-dispatcher.js';
import { AgentMailbox } from './application/agent-mailbox.js';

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
  const studio = new StudioService(new StudioRepository(repository.database), repository);
  const organization = new OrganizationService(
    new OrganizationRepository(repository.database),
    studio,
    repository
  );
  studio.organization = organization;
  const mailbox = new AgentMailbox(events);
  const taskRunner = new TaskRunner({ workspace, runtime, events, studio, mailbox });
  const dispatcher = new CompanyDispatcher();
  const scheduler = new MissionScheduler({ taskRunner, workspace, events, dispatcher, mailbox });

  return { repository, workspace, events, scheduler, studio, dispatcher };
}

/**
 * @param {string} directory
 * @param {import('./application/ports.js').AgentRuntime} runtime
 */
export function createCompany(directory, runtime = execute) {
  const company = new MissionService(createDependencies(directory, runtime));
  company.organization = company.studio.organization;
  company.executive = new ExecutiveService(company, runtime);
  return company;
}

// Compatibility for Phase 1 scripts that instantiated Company directly.
export class Company extends MissionService {
  constructor(directory, runtime = execute) {
    super(createDependencies(directory, runtime));
    this.organization = this.studio.organization;
    this.executive = new ExecutiveService(this, runtime);
  }

  get db() {
    return this.repository.database;
  }

  event(mission, type, message, details) {
    this.events.record(mission, type, message, details);
  }
}
