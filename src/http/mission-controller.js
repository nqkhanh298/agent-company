import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { agents } from '../domain/agents.js';
import { sendJson } from './http-response.js';

export class MissionController {
  constructor(company) {
    this.company = company;
  }

  list(response) {
    sendJson(response, 200, {
      missions: this.company.list(),
      agents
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

  action(response, missionId, input) {
    const mission = this.company.action(missionId, input.action, input.feedback);
    sendJson(response, 200, mission);
  }

  communicate(response, missionId, input) {
    sendJson(response, 200, this.company.communicate(missionId, input));
  }
}
