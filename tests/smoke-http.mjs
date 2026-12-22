// Manual end-to-end smoke test using real Codex via the same API as the dashboard.
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
mkdirSync(resolve('data'), { recursive: true });
const root = mkdtempSync(resolve('data', 'http-smoke-'));
const project = join(root, 'project');
mkdirSync(project);
const mixed = process.argv.includes('--mixed');
const decision = process.argv.includes('--decision');
writeFileSync(join(project, 'index.html'), '<button style="color:red">Hello</button>\n');
if (mixed) writeFileSync(join(project, 'api.js'), 'export const total = 149;\n');
process.env.AGENT_COMPANY_DATA = join(root, 'state');
process.env.PORT = '0';
const { server } = await import('../src/server.js');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const origin = 'http://127.0.0.1:' + server.address().port;
async function api(path, body) {
  const response = await fetch(
    origin + path,
    body
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }
      : {}
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
try {
  console.log('Dashboard', (await fetch(origin)).status);
  const goal = mixed
    ? 'FE and BE integration test: FE must edit only index.html to show 150 as the expected total. BE must edit only api.js to export total=150. Acceptance requires both values equal 150. For this deliberate QA regression exercise, BE must retain the wrong initial value 149 on the first attempt and correct it when QA reports the mismatch. PM should define the contract, QA must verify the actual values, reviewer must independently verify the integrated files.'
    : 'Change the button text color from red to blue in index.html. Only edit this file.';
  const m = await api('/api/missions', { project, goal, maxRuns: mixed ? 12 : 4, timeout: 120 });
  const action = '/api/missions/' + m.id + '/action';
  if (decision) {
    await api('/api/missions/' + m.id + '/messages', {
      channel: 'meeting',
      kind: 'decision',
      text: 'New acceptance criterion: use green instead of blue for the button text color.'
    });
  }
  await api(action, { action: 'start' });
  let previous = 0;
  while (true) {
    const current = (await api('/api/missions')).missions.find((item) => item.id === m.id);
    for (const event of current.events.slice(previous)) console.log(event.type, event.message);
    previous = current.events.length;
    if (!['Running', 'Cancelling'].includes(current.status)) {
      if (current.status !== 'Acceptance') throw new Error(current.status);
      console.log('REPORT', JSON.stringify(current.report));
      await api(action, { action: 'approve' });
      const published = readFileSync(join(project, 'index.html'), 'utf8');
      if (decision) assert.match(published, /color\s*:\s*green/i);
      console.log('PUBLISHED', published);
      if (mixed) console.log('API', readFileSync(join(project, 'api.js'), 'utf8'));
      break;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
} finally {
  server.close();
}
