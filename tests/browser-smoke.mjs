import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
mkdirSync(resolve('data'), { recursive: true });
const root = mkdtempSync(resolve('data', 'browser-smoke-'));
process.env.AGENT_COMPANY_DATA = join(root, 'state');
process.env.PORT = '0';
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
async function renderDashboard(url, profile) {
  const chrome =
    process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const child = spawn(
    chrome,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + join(root, profile),
      '--virtual-time-budget=3000',
      '--dump-dom',
      url
    ],
    { windowsHide: true }
  );
  let dom = '';
  child.stdout.on('data', (chunk) => (dom += chunk));
  child.stderr.resume();
  const code = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
  assert.equal(code, 0);
  return dom;
}

try {
  const url = 'http://127.0.0.1:' + server.address().port;
  const dom = await renderDashboard(url, 'empty-profile');
  assert.match(dom, /Chưa có mission/);
  assert.match(dom, /Agent đang làm/);
  assert.match(dom, /Local/);

  const project = join(root, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'index.html'), '<button>Test</button>');

  const response = await fetch(url + '/api/missions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, goal: 'Change button color' })
  });
  assert.equal(response.status, 201);

  const populatedDom = await renderDashboard(url, 'populated-profile');
  assert.match(populatedDom, /Change button color/);
  assert.match(populatedDom, /FE · Backlog/);
  assert.match(populatedDom, /Reviewer · Backlog/);
  assert.match(populatedDom, /Duyệt &amp; chạy/);
  assert.match(populatedDom, /mission\.planned/);
  console.log('Chrome rendered both the empty dashboard and the planned swarm.');
} finally {
  server.close();
}
