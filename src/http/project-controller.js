import { sendJson } from './http-response.js';

export class ProjectController {
  constructor(folderPicker) {
    this.folderPicker = folderPicker;
  }

  async selectFolder(response, input) {
    const path = await this.folderPicker.choose(input.initialPath);
    sendJson(response, 200, { path });
  }
}
