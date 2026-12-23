import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { agents } from '../domain/agents.js';
import { sendJson } from './http-response.js';

export class MissionController {
  constructor(company) {
    this.company = company;
  }

  list(response) {
    const { profiles, active } = this.company.studio.profileState();
    sendJson(response, 200, {
      missions: this.company.list(),
      agents,
      operations: this.company.dispatcher.state(),
      templates: this.company.studio.templates().map(({ id, name }) => ({ id, name })),
      roster: Object.fromEntries(
        profiles.filter(({ id, role }) => active[role] === id).map(({ role, name }) => [role, name])
      )
    });
  }

  create(response, input) {
    const { project } = input;
    if (!project || !existsSync(project) || !statSync(project).isDirectory()) {
      throw new Error('Project folder does not exist');
    }

    const mission = this.company.create({ ...input, project: resolve(project) });
    sendJson(response, 201, mission);
  }

  async action(response, missionId, input) {
    const mission = await this.company.action(missionId, input.action, input.feedback);
    sendJson(response, 200, mission);
  }

  communicate(response, missionId, input) {
    sendJson(response, 200, this.company.communicate(missionId, input));
  }
}
