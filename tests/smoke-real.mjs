// Explicit manual smoke test. Uses the logged-in Codex account and consumes usage.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createCompany } from '../src/company.js';
mkdirSync(resolve('data'), { recursive: true });
const root = mkdtempSync(resolve('data', 'smoke-'));
const project = join(root, 'project');
mkdirSync(project);
writeFileSync(join(project, 'index.html'), '<button style="color:red">Hello</button>\n');
const company = createCompany(join(root, 'state'));
const mission = company.create({
  project,
  goal: 'Change the button text color from red to blue in index.html. Only edit this file.',
  maxRuns: 4,
  timeout: 120
});
company.start(mission.id);
let previous = 0;
while (true) {
  const m = company.get(mission.id);
  for (const e of m.events.slice(previous)) console.log(e.type, e.message);
  previous = m.events.length;
  if (!['Running', 'Cancelling'].includes(m.status)) {
    console.log('FINAL', m.status, 'RUNS', m.attempts);
    if (m.status === 'Acceptance') {
      company.action(m.id, 'approve');
      console.log('PUBLISHED', readFileSync(join(project, 'index.html'), 'utf8'));
    } else process.exitCode = 1;
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
