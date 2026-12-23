import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createCompany } from '../src/company.js';
import { createHttpServer } from '../src/http/http-server.js';

mkdirSync('data', { recursive: true });
const root = mkdtempSync('data/organization-browser-');
const project = join(root, 'project');
mkdirSync(project);
const company = createCompany(join(root, 'state'), async () => ({ answer: 'PASS' }));
const mission = company.create({ project, goal: 'Change button' });
const server = createHttpServer(company);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.waitForSelector('.office-camera-controls');
  const ceo = page.locator('#ceoDesk');
  const initialPosition = await ceo.evaluate((element) => element.style.left);
  await page.locator('.office-camera-controls button').nth(1).click();
  await page.waitForFunction(
    (initial) => document.querySelector('#ceoDesk').style.left !== initial,
    initialPosition
  );
  const zoomedPosition = await ceo.evaluate((element) => element.style.left);
  await page.locator('#officeMap [data-role=FE]').click();
  const selection = await page.locator('#officeMap .is-selected').getAttribute('data-task');
  const canvas = await page.locator('#officeMap canvas').elementHandle();
  assert.ok(selection);
  await page.click('#teamNav');
  await page.click('[data-studio-tab=organization]');
  await page.waitForSelector('#organizationForm');
  await page.selectOption('#organizationRecord', 'employee-FE');
  assert.match(await page.locator('.organization-history').innerText(), /FE/);
  assert.ok((await page.locator('.organization-history').innerText()).includes(mission.id));
  const form = page.locator('#organizationForm');
  const choose = (name, value) => form.locator('[name=' + name + ']').selectOption(value);
  const fill = (name, value) => form.locator('[name=' + name + ']').fill(value);
  const save = async () => {
    await form.locator('button[type=submit]').click();
    await page.waitForSelector('#organizationStatus:has-text("Đã lưu.")');
  };
  await page.click('[data-org-category=departments]');
  await fill('name', 'Platform');
  await save();
  const department = await page.locator('#organizationRecord').inputValue();
  await page.click('[data-org-category=positions]');
  await fill('name', 'Platform FE');
  await choose('departmentId', department);
  await choose('role', 'FE');
  await choose('reportsToPositionId', 'position-Tech Lead');
  await save();
  const position = await page.locator('#organizationRecord').inputValue();
  await page.locator('#organizationTools details').first().locator('summary').click();
  await page.locator('[data-org-kind=positions][data-org-id="' + position + '"]').click();
  assert.equal(await form.locator('[name=reportsToPositionId]').inputValue(), 'position-Tech Lead');
  await page.click('[data-org-category=employees]');
  await fill('name', 'Frontend One');
  await choose('positionId', position);
  await save();
  const first = await page.locator('#organizationRecord').inputValue();
  await page.selectOption('#organizationRecord', '');
  await fill('name', 'Frontend Two');
  await choose('positionId', position);
  await choose('managerId', first);
  await fill('skills', 'Accessibility');
  await save();
  const second = await page.locator('#organizationRecord').inputValue();
  assert.notEqual(first, second);
  assert.equal(await page.locator('.organization-roster [data-org-id="' + first + '"]').count(), 1);
  assert.equal(
    await page.locator('.organization-roster [data-org-id="' + second + '"]').count(),
    1
  );
  await page.selectOption('#organizationRecord', first);
  await choose('managerId', second);
  await form.locator('button[type=submit]').click();
  await page.waitForSelector('#organizationStatus:has-text("cycle")');
  await page.selectOption('#organizationRecord', second);
  await choose('managerId', '');
  await fill('seniority', 'Senior');
  await save();
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#retireEmployee');
  await page.waitForSelector('#organizationForm fieldset[disabled]');
  assert.equal(
    company.organization.state().employees.find(({ id }) => id === second).status,
    'retired'
  );
  await page.click('[data-studio-tab=memory]');
  await page.waitForSelector('#memoryForm');
  await page.selectOption('#memoryForm [name=scope]', 'employee');
  await page.selectOption('#memoryForm [name=target]', first);
  await page.fill('#memoryForm [name=text]', 'Employee-specific guidance');
  await page.click('#memoryForm button[type=submit]');
  await page.waitForSelector('#memoryRecords:has-text("Employee-specific guidance")');
  await page.click('[data-studio-tab=profiles]');
  await page.waitForSelector('#profileForm');
  await page.click('#closeOfficeTool');
  assert.equal(await page.locator('#officeMap .is-selected').getAttribute('data-task'), selection);
  assert.equal(await page.evaluate(() => localStorage.getItem('mission')), mission.id);
  assert.equal(await canvas.evaluate((element) => element.isConnected), true);
  assert.equal(await ceo.evaluate((element) => element.style.left), zoomedPosition);
  assert.deepEqual(errors, []);
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await fallback.goto('http://127.0.0.1:' + server.address().port);
  await fallback.waitForSelector('body.office-fallback');
  await fallback.click('#teamNav');
  await fallback.click('[data-studio-tab=organization]');
  await fallback.waitForSelector('#organizationForm');
  await fallback.selectOption('#organizationRecord', second);
  await fallback.waitForSelector('#organizationForm fieldset[disabled]');
  console.log('Organization browser verified', root);
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  company.close();
}
