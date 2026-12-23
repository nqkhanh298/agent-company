import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sendJson } from './http-response.js';

const STATIC_FILES = new Map([
  ['/js/views/organization.js', 'js/views/organization.js'],
  ['/organization.css', 'organization.css'],
  ['/js/views/executive.js', 'js/views/executive.js'],
  ['/', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
  ['/hybrid.css', 'hybrid.css'],
  ['/office-world.css', 'office-world.css'],
  ['/js/api.js', 'js/api.js'],
  ['/js/dom.js', 'js/dom.js'],
  ['/js/markdown.js', 'js/markdown.js'],
  ['/markdown.css', 'markdown.css'],
  ['/studio.css', 'studio.css'],
  ['/js/views/studio.js', 'js/views/studio.js'],
  ['/js/views/team-templates.js', 'js/views/team-templates.js'],
  ['/js/usage.js', 'js/usage.js'],
  ['/js/replay.js', 'js/replay.js'],
  ['/js/mission-store.js', 'js/mission-store.js'],
  ['/js/mission-controller.js', 'js/mission-controller.js'],
  ['/js/views/office-widgets.js', 'js/views/office-widgets.js'],
  ['/js/views/operations.js', 'js/views/operations.js'],
  ['/js/views/kanban.js', 'js/views/kanban.js'],
  ['/js/views/delivery.js', 'js/views/delivery.js'],
  ['/js/views/office.js', 'js/views/office.js'],
  ['/js/views/mission-display.js', 'js/views/mission-display.js'],
  ['/js/views/inspector.js', 'js/views/inspector.js'],
  ['/js/views/swarm.js', 'js/views/swarm.js'],
  ['/js/views/messages.js', 'js/views/messages.js'],
  ['/js/office/models.js', 'js/office/models.js'],
  ['/js/office/world.js', 'js/office/world.js'],
  ['/js/office/camera.js', 'js/office/camera.js'],
  ['/js/office/scene.js', 'js/office/scene.js'],
  ['/js/office/activities.js', 'js/office/activities.js'],
  ['/js/office/navigation.js', 'js/office/navigation.js'],
  ['/js/office/pool-motion.js', 'js/office/pool-motion.js'],
  ['/js/office/tool-window.js', 'js/office/tool-window.js']
]);
const VENDOR_FILES = new Map([
  ['/vendor/three/three.module.js', 'three/build/three.module.js'],
  ['/vendor/three/three.core.js', 'three/build/three.core.js'],
  ['/vendor/marked/marked.esm.js', 'marked/lib/marked.esm.js'],
  ['/vendor/dompurify/purify.es.mjs', 'dompurify/dist/purify.es.mjs']
]);

const CONTENT_TYPES = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css'
};

export function serveStaticFile(response, pathname, publicDirectory) {
  const vendorFile = VENDOR_FILES.get(pathname);
  if (vendorFile) {
    const contents = readFileSync(join('node_modules', vendorFile));
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    return response.end(contents);
  }
  const file = STATIC_FILES.get(pathname);
  if (!file) return sendJson(response, 404, { error: 'Not found' });

  const contents = readFileSync(join(publicDirectory, file));
  const extension = file.split('.').at(-1);

  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[extension] + '; charset=utf-8'
  });
  response.end(contents);
}
