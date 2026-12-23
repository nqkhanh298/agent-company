import { sendJson } from './http-response.js';

export class StudioController {
  constructor(studio) {
    this.studio = studio;
  }

  list(response) {
    sendJson(response, 200, this.studio.state());
  }

  saveProfile(response, input) {
    sendJson(response, 200, this.studio.saveProfile(input));
  }

  activateProfile(response, input) {
    sendJson(response, 200, this.studio.activateProfile(input.id));
  }

  saveMemory(response, input) {
    sendJson(response, 200, this.studio.saveMemory(input));
  }

  deleteMemory(response, input) {
    sendJson(response, 200, this.studio.deleteMemory(input.id));
  }

  saveTemplate(response, input) {
    sendJson(response, 200, this.studio.saveTemplate(input));
  }
}
