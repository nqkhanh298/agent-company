import { createCompany } from '../src/company.js';
import { createHttpServer } from '../src/http/http-server.js';
import { chromium } from 'playwright-core';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { once } from 'node:events';
mkdirSync('data', { recursive: true });
const root = mkdtempSync('data/executive-');
const project = join(root, 'project');
mkdirSync(project);
writeFileSync(join(project, 'index.html'), '<main>Fixture</main>');
let repaired = false;
const company = createCompany(join(root, 'state'), async ({ prompt, readonly, cwd }) => {
  if (prompt.startsWith('You are the COO.'))
    return {
      answer: JSON.stringify({
        reply: 'Plan',
        complexity: 'Small',
        estimate: '1000 tokens',
        tasks: [
          { role: 'FE', title: 'Render' },
          { role: 'Reviewer', title: 'Inspect' }
        ]
      })
    };
  if (!readonly)
    writeFileSync(
      join(cwd, 'index.html'),
      '<meta name="viewport" content="width=device-width"><main>Fixture</main>' +
        (repaired ? '' : '<img src="/missing.png"><script>console.error("broken")</script>')
    );
  return { answer: 'PASS' };
});

const server = createHttpServer(company);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
);
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.click('#executiveNav');
  await page.fill('#executiveText', 'button');
  await page.click('#delegate');
  await page.fill('#projectDirectory', project);
  await page.check('[name=browserCheck]');
  await page.fill('[name=browserText]', 'Fixture');
  await page.click('#createForm button[type=submit]');
  await page.waitForSelector('#executivePlan:has-text("1000 tokens")');
  const [{ id }] = company.list();
  await page.fill('#executiveText', 'ưu tiên cao');
  page.on('dialog', (dialog) => dialog.accept());
  await page.click('#executiveForm button[type=submit]');
  await page.waitForSelector('#executiveHistory:has-text("high")');
  company.start(id);
  await page.waitForSelector('#executiveEvidence:has-text("broken")');
  assert.equal(company.get(id).status, 'Blocked');
  assert.match(company.get(id).evidence.error, /missing.png/);
  repaired = true;
  company.start(id);
  await page.waitForSelector('#executiveReport:has-text("Acceptance")');
  await page.waitForFunction(
    () =>
      document.querySelectorAll('#executiveEvidence img').length === 2 &&
      [...document.querySelectorAll('#executiveEvidence img')].every((img) => img.naturalWidth > 0)
  );
  assert.equal(company.get(id).tasks.at(-1).runs.length, 1);
  await page.screenshot({ path: join(root, 'office.png') });
  const hostProject = join(root, 'host-project');
  mkdirSync(hostProject);
  const manifest = {
    name: 'host-qa-fixture',
    version: '1.0.0',
    scripts: { 'format:check': 'node --version', test: 'node --version' }
  };
  writeFileSync(join(hostProject, 'package.json'), JSON.stringify(manifest));
  writeFileSync(
    join(hostProject, 'package-lock.json'),
    JSON.stringify({
      name: manifest.name,
      version: manifest.version,
      lockfileVersion: 3,
      packages: { '': { name: manifest.name, version: manifest.version } }
    })
  );
  mkdirSync(join(hostProject, 'tests'));
  writeFileSync(
    join(hostProject, 'tests', 'fixture-browser.mjs'),
    'console.log("Fixture harness")'
  );
  const hostMission = company.create({ project: hostProject, goal: 'button' });
  const originalRuntime = company.scheduler.taskRunner.runtime;
  company.scheduler.taskRunner.runtime = async ({ readonly }) => ({
    answer: readonly ? 'BLOCKED\nEPERM' : 'Implemented'
  });
  company.start(hostMission.id);
  await page.reload();
  await page.click('#executiveNav');
  // The current mission may change after creation; select host mission via the persisted selection.
  await page.evaluate((id) => localStorage.setItem('mission', id), hostMission.id);
  await page.reload();
  await page.click('#executiveNav');
  await page.waitForSelector('#hostCheck:visible');
  await page.click('#hostCheck');
  await page.waitForSelector('#hostEvidence:has-text("npm test")');
  await page.waitForSelector('#hostEvidence:has-text("fixture-browser.mjs")');
  assert.equal(company.get(hostMission.id).hostEvidence.ok, true);
  assert.equal(company.get(hostMission.id).status, 'Blocked');
  company.scheduler.taskRunner.runtime = originalRuntime;
  console.log('Verified', root);
} finally {
  await browser.close();
  server.close();
  company.close();
}
