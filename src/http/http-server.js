import { OrganizationController } from './organization-controller.js';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { MissionController } from './mission-controller.js';
import { ProjectController } from './project-controller.js';
import { StudioController } from './studio-controller.js';
import { WindowsFolderPicker } from '../infrastructure/workspace/windows-folder-picker.js';
import { serveStaticFile } from './static-files.js';
import { sendJson, readJsonBody, isSameOrigin, hasJsonContentType } from './http-response.js';

const MISSION_LIST_PATH = '/api/missions';
const MISSION_ACTION_PATTERN = /^\/api\/missions\/([\w-]+)\/action$/;
const MISSION_MESSAGE_PATTERN = /^\/api\/missions\/([\w-]+)\/messages$/;

export function createHttpServer(
  company,
  publicDirectory = resolve('public'),
  folderPicker = new WindowsFolderPicker()
) {
  const controller = new MissionController(company);
  const projectController = new ProjectController(folderPicker);
  const organizationController = new OrganizationController(company.organization);
  const studioController = new StudioController(company.studio);

  return createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://localhost');

      if (request.method === 'GET') {
        const image = pathname.match(/^\/api\/evidence\/([a-f0-9-]+)\/([a-f0-9-]+\.png)$/);
        if (image) {
          const mission = company.get(image[1]);
          if (
            !mission.events.some(
              (event) =>
                event.type.startsWith('browser.') &&
                event.detail?.views?.some((view) => view.image === image[2])
            )
          )
            throw Error('Unknown evidence');
          const bytes = company.workspace.image(mission, image[2]);
          response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
          return response.end(bytes);
        }
        if (pathname === MISSION_LIST_PATH) return controller.list(response);
        if (pathname === '/api/organization') return organizationController.list(response);
        if (pathname === '/api/studio') return studioController.list(response);
        return serveStaticFile(response, pathname, publicDirectory);
      }

      if (request.method !== 'POST') {
        return sendJson(response, 405, { error: 'Method not allowed' });
      }
      if (!isSameOrigin(request)) {
        return sendJson(response, 403, { error: 'Invalid origin' });
      }
      if (!hasJsonContentType(request)) {
        return sendJson(response, 415, { error: 'JSON required' });
      }

      const input = await readJsonBody(request);

      if (pathname.startsWith('/api/organization/'))
        return organizationController.action(response, pathname, input);
      if (pathname === '/api/executive')
        return sendJson(response, 200, await company.executive.ask(input));
      if (pathname === '/api/studio/profiles') return studioController.saveProfile(response, input);
      if (pathname === '/api/studio/activate')
        return studioController.activateProfile(response, input);
      if (pathname === '/api/studio/memories') return studioController.saveMemory(response, input);
      if (pathname === '/api/studio/delete-memory')
        return studioController.deleteMemory(response, input);
      if (pathname === '/api/studio/templates')
        return studioController.saveTemplate(response, input);

      if (pathname === '/api/projects/select-folder')
        return await projectController.selectFolder(response, input);
      if (pathname === MISSION_LIST_PATH) return controller.create(response, input);

      const match = pathname.match(MISSION_ACTION_PATTERN);
      if (match) return await controller.action(response, match[1], input);
      const messageMatch = pathname.match(MISSION_MESSAGE_PATTERN);
      if (messageMatch) return controller.communicate(response, messageMatch[1], input);

      return sendJson(response, 404, { error: 'Not found' });
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  });
}
