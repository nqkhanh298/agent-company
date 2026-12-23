import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createCompany } from '../src/company.js';
import { createHttpServer } from '../src/http/http-server.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitUntil(check, label) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await sleep(100);
  }
  throw new Error('Timed out: ' + label);
}

mkdirSync(resolve('data'), { recursive: true });
const root = mkdtempSync(resolve('data', 'phase2-browser-'));
const project = join(root, 'project');
mkdirSync(project);
writeFileSync(join(project, 'index.html'), '<button>Hi</button>');
const company = createCompany(
  join(root, 'state'),
  async ({ prompt, cwd, readonly, communication }) => {
    if (prompt.includes('Acceptance demo')) {
      if (!readonly) writeFileSync(join(cwd, 'index.html'), '<button>Accepted</button>');
      if (!readonly)
        communication.call('send_message', {
          to: 'Reviewer',
          kind: 'note',
          text: '**Checkout ready**'
        });
      return {
        answer: readonly ? 'PASS\nVerified' : 'Updated',
        usage: { input_tokens: 100, cached_input_tokens: 20, output_tokens: 50 }
      };
    }
    throw new Error('Test blocker');
  }
);
const mission = company.create({ project, goal: 'Change button color' });
company.start(mission.id);
await waitUntil(() => company.get(mission.id).status === 'Blocked', 'fixture blocked');
const folderSelections = [];
const folderPicker = {
  async choose(initialPath) {
    folderSelections.push(initialPath);
    return folderSelections.length === 1 ? project : null;
  }
};
const server = createHttpServer(company, resolve('public'), folderPicker);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const profile = join(root, 'profile');
const chrome =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const child = spawn(
  chrome,
  [
    '--headless',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,1000',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    origin
  ],
  { windowsHide: true, stdio: 'ignore' }
);
let socket;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  await waitUntil(() => existsSync(portFile), 'Chrome DevTools');
  const port = readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
  const page = await waitUntil(
    async () =>
      (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(
        (target) => target.type === 'page'
      ),
    'page'
  );
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const response = JSON.parse(event.data);
    const handler = pending.get(response.id);
    if (!handler) return;
    pending.delete(response.id);
    if (response.error) handler.reject(new Error(response.error.message));
    else handler.resolve(response.result);
  });
  function command(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await command('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  }
  await waitUntil(
    () =>
      evaluate(
        "document.body?.classList.contains('office-world-ready') && !document.body.classList.contains('office-loading') && !!document.querySelector('#officeMap [data-role=FE]')"
      ),
    '3D office rendered'
  );
  await command('Page.enable');
  // Hold the 3D module request on reload to verify that a slow startup never exposes the old layout.
  let pausedRequest;
  const capturePausedRequest = (event) => {
    const response = JSON.parse(event.data);
    if (response.method === 'Fetch.requestPaused') pausedRequest = response.params.requestId;
  };
  socket.addEventListener('message', capturePausedRequest);
  await command('Fetch.enable', {
    patterns: [{ urlPattern: '*/js/office/scene.js', requestStage: 'Request' }]
  });
  await command('Page.reload', { ignoreCache: true });
  await waitUntil(() => pausedRequest, '3D module request paused');
  assert.equal(
    await evaluate(
      "document.body.classList.contains('office-loading') && getComputedStyle(document.querySelector('.navigation')).visibility === 'hidden' && getComputedStyle(document.querySelector('main')).visibility === 'hidden' && getComputedStyle(document.querySelector('#officeLoading')).display === 'flex'"
    ),
    true
  );
  await command('Fetch.continueRequest', { requestId: pausedRequest });
  await command('Fetch.disable');
  socket.removeEventListener('message', capturePausedRequest);
  await waitUntil(
    () =>
      evaluate(
        "document.body?.classList.contains('office-world-ready') && !document.body.classList.contains('office-loading') && document.querySelector('#officeMap [data-role=FE]')?.style.left !== undefined && !!document.querySelector('.office-camera-controls')"
      ),
    'first rendered frame revealed'
  );
  await sleep(500);
  const idlePosition = await evaluate(
    "document.querySelector('#officeMap [data-role=COO]').style.left"
  );
  await waitUntil(
    () =>
      evaluate(
        `document.querySelector('#officeMap [data-role=COO]').style.left !== ${JSON.stringify(idlePosition)} && document.querySelector('#officeMap [data-role=COO]').textContent.includes('Đang rảnh')`
      ),
    'idle character activity'
  );
  const overview = await command('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'office-overview.png'), Buffer.from(overview.data, 'base64'));
  const initialPosition = await evaluate(
    "document.querySelector('#officeMap [data-role=FE]').style.left"
  );
  await evaluate('document.querySelector(\'[aria-label="Phóng to"]\').click()');
  await waitUntil(
    () =>
      evaluate(
        `document.querySelector('#officeMap [data-role=FE]').style.left !== ${JSON.stringify(initialPosition)}`
      ),
    'camera zoom'
  );
  await evaluate('document.querySelector(\'[aria-label="Về góc nhìn ban đầu"]\').click()');
  await waitUntil(
    () =>
      evaluate(
        `document.querySelector('#officeMap [data-role=FE]').style.left === ${JSON.stringify(initialPosition)}`
      ),
    'camera reset'
  );
  await evaluate('document.querySelector(\'[aria-label="Xoay góc nhìn"]\').click()');
  await waitUntil(
    () =>
      evaluate(
        `document.querySelector('#officeMap [data-role=FE]').style.left !== ${JSON.stringify(initialPosition)}`
      ),
    'camera rotation'
  );
  await evaluate('document.querySelector(\'[aria-label="Về góc nhìn ban đầu"]\').click()');
  await evaluate("document.querySelector('#officeMap [data-role=FE]').click()");
  assert.match(await evaluate("document.querySelector('#taskDetails').innerText"), /Test blocker/);
  assert.match(await evaluate("document.querySelector('#taskDetails').innerText"), /Bị chặn/);
  await command('Page.enable');
  const screenshot = await command('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'office.png'), Buffer.from(screenshot.data, 'base64'));
  await evaluate("window.originalOfficeCanvas = document.querySelector('#officeMap canvas')");
  await evaluate("document.querySelector('#missionsNav').click()");
  assert.equal(
    await evaluate(
      "!document.querySelector('#officeToolWindow').hidden && !document.querySelector('#officeView').hidden && document.querySelector('#officeMap canvas') === window.originalOfficeCanvas && document.querySelector('#officeMap canvas').clientWidth > 0"
    ),
    true
  );
  assert.equal(
    await evaluate("document.querySelector('#kanban .is-selected [data-task]').dataset.task"),
    'FE'
  );
  await sleep(200);
  const toolScreenshot = await command('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'office-tool.png'), Buffer.from(toolScreenshot.data, 'base64'));
  await evaluate("document.querySelector('#swarmNav').click()");
  assert.equal(
    await evaluate("document.querySelector('#swarmGraph .is-selected').dataset.task"),
    'FE'
  );
  await evaluate("document.querySelector('#meetingOpen').click()");
  assert.equal(
    await evaluate(
      "!document.querySelector('#messagesView').hidden && !document.querySelector('#officeView').hidden"
    ),
    true
  );
  const markdownMessage =
    'Use green\n\n## Test report\n\n**Passed**\n\n- First item\n\n| Check | Result |\n| --- | --- |\n| Browser | PASS |\n\n`sample`\n\n<script>window.markdownExecuted=true;</script>\n\n[Unsafe](javascript:alert(1))';
  await evaluate(
    `document.querySelector('[data-channel=meeting]').click(); document.querySelector('#messageText').value=${JSON.stringify(markdownMessage)}; document.querySelector('#decisionMessage').checked=true; document.querySelector('#messageForm').requestSubmit()`
  );
  await waitUntil(() => company.get(mission.id).decisionVersion === 1, 'CEO decision persisted');
  await waitUntil(
    () => evaluate("document.querySelector('#chatFeed').innerText.includes('Use green')"),
    'chat refreshed'
  );
  assert.equal(
    await evaluate(
      "!!document.querySelector('#chatFeed .markdown-body h2') && !!document.querySelector('#chatFeed .markdown-body strong') && !!document.querySelector('#chatFeed .markdown-body li') && !!document.querySelector('#chatFeed .markdown-body table') && !!document.querySelector('#chatFeed .markdown-body code')"
    ),
    true
  );
  assert.equal(
    await evaluate(
      "!window.markdownExecuted && !document.querySelector('#chatFeed a[href^=javascript]') && !document.querySelector('#chatFeed script')"
    ),
    true
  );
  assert.match(
    await evaluate("document.querySelector('#decisionBadge').innerText"),
    /v1 · Chờ áp dụng/
  );
  await evaluate("document.querySelector('#closeOfficeTool').click()");
  assert.equal(await evaluate("document.querySelector('#officeToolWindow').hidden"), true);
  await evaluate("document.querySelector('#directMessage').click()");
  assert.match(await evaluate("document.querySelector('#channelTitle').innerText"), /FE/);
  await evaluate(
    "document.querySelector('#officeNav').click(); document.querySelector('#reduceMotion').checked=true; document.querySelector('#reduceMotion').dispatchEvent(new Event('change'))"
  );
  assert.equal(
    await evaluate("document.documentElement.classList.contains('reduce-motion')"),
    true
  );
  assert.equal(
    await evaluate("document.querySelector('#officeMap .is-selected').dataset.task"),
    'FE'
  );
  await command('Network.enable');
  await command('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  await waitUntil(
    () => evaluate("document.querySelector('#connection').innerText.includes('Mất kết nối')"),
    'offline'
  );
  assert.match(
    await evaluate("document.querySelector('#officeMap .is-selected').innerText"),
    /Chưa xác định/
  );
  await command('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await waitUntil(
    () => evaluate("document.querySelector('#connection').innerText.includes('Local')"),
    'reconnect'
  );
  assert.match(
    await evaluate("document.querySelector('#officeMap .is-selected').innerText"),
    /Bị chặn/
  );
  await evaluate(
    "Array.from(document.querySelectorAll('#actions button')).find(button => button.textContent === 'Dừng mission').click()"
  );
  await waitUntil(
    () => company.get(mission.id).status === 'Cancelled',
    'blocked mission cancelled'
  );
  await waitUntil(
    () =>
      evaluate(
        "document.querySelector('#status').textContent === 'Ready' && document.querySelector('#summary').hidden && localStorage.getItem('mission') === ''"
      ),
    'cancelled mission leaves the office idle'
  );
  await evaluate(
    "Array.from(document.querySelectorAll('#history button')).find(button => button.textContent.includes('Đã hủy')).click()"
  );
  await waitUntil(
    () => evaluate("document.querySelector('#status').textContent === 'Cancelled'"),
    'cancelled history remains accessible'
  );
  await evaluate("document.querySelector('#officeNav').click()");
  assert.equal(
    await evaluate(
      "document.querySelector('#status').textContent === 'Ready' && document.querySelector('#summary').hidden"
    ),
    true
  );
  await evaluate("document.querySelector('#ceoDesk').click()");
  assert.equal(await evaluate("document.querySelector('#createDialog').open"), true);
  await evaluate("document.querySelector('#selectProjectFolder').click()");
  await waitUntil(
    () =>
      evaluate(`document.querySelector('#projectDirectory').value === ${JSON.stringify(project)}`),
    'folder selected through picker'
  );
  await evaluate("document.querySelector('#selectProjectFolder').click()");
  await waitUntil(
    () => evaluate("document.querySelector('#folderPickerStatus').innerText.includes('Đã hủy')"),
    'folder selection cancelled'
  );
  assert.equal(await evaluate("document.querySelector('#projectDirectory').value"), project);
  assert.deepEqual(folderSelections, ['', project]);
  await evaluate(
    `document.querySelector('#createForm [name=project]').value = ${JSON.stringify(project)}; document.querySelector('#createForm [name=goal]').value='Acceptance demo button'; document.querySelector('#createForm').requestSubmit()`
  );
  const demo = await waitUntil(
    () => company.list().find((item) => item.goal === 'Acceptance demo button'),
    'CEO mission created'
  );
  await waitUntil(
    () => evaluate("document.querySelector('#actions button')?.innerText.includes('Duyệt')"),
    'start action visible'
  );
  await evaluate("document.querySelector('#actions button').click()");
  await waitUntil(() => company.get(demo.id).status === 'Acceptance', 'acceptance ready');
  await waitUntil(
    () => evaluate("document.querySelector('#actions button')?.innerText.includes('Nghiệm thu')"),
    'approve visible'
  );
  await evaluate("document.querySelector('#actions button').click()");
  assert.equal(
    await evaluate(
      "document.querySelector('#actionDialog').open && !document.querySelector('#officeView').hidden"
    ),
    true
  );
  await evaluate("document.querySelector('#actionForm').requestSubmit()");
  await waitUntil(
    () => company.get(demo.id).status === 'Accepted',
    'approval through office dialog'
  );
  assert.equal(readFileSync(join(project, 'index.html'), 'utf8'), '<button>Accepted</button>');
  await evaluate(
    "document.querySelector('#messagesNav').click(); document.querySelector('[data-channel=agents]').click()"
  );
  await waitUntil(
    () =>
      evaluate(
        "document.querySelector('.agent-conversation strong')?.textContent === 'Checkout ready' && document.querySelector('#messageForm').hidden"
      ),
    'agent conversation rendered'
  );
  await evaluate("document.querySelector('#closeOfficeTool').click()");
  await evaluate("document.querySelector('#teamNav').click()");
  await waitUntil(
    () => evaluate("!!document.querySelector('#profileForm')"),
    'Agent Studio visible'
  );
  const studioScreenshot = await command('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'studio.png'), Buffer.from(studioScreenshot.data, 'base64'));
  await evaluate(`(() => {
    const select = document.querySelector('#profileSelect');
    select.value = '';
    select.dispatchEvent(new Event('change'));
    const form = document.querySelector('#profileForm');
    form.elements.name.value = 'Browser specialist';
    form.elements.instructions.value = 'Use accessible buttons';
    form.elements.runtime.value = 'gemini';
    form.requestSubmit();
  })()`);
  await waitUntil(
    () => company.studio.state().profiles.some(({ name }) => name === 'Browser specialist'),
    'profile saved'
  );
  assert.equal(
    company.studio.state().profiles.find(({ name }) => name === 'Browser specialist').runtime,
    'gemini'
  );
  await waitUntil(
    () => evaluate("!document.querySelector('#activateProfile')?.disabled"),
    'profile activation available'
  );
  await evaluate("document.querySelector('#activateProfile').click()");
  await waitUntil(
    () =>
      company.studio.state().active.FE ===
      company.studio.state().profiles.find(({ name }) => name === 'Browser specialist')?.id,
    'profile activated'
  );
  await evaluate("document.querySelector('[data-studio-tab=memory]').click()");
  await waitUntil(() => evaluate("!!document.querySelector('#memoryForm')"), 'memory form visible');
  await evaluate(
    "document.querySelector('#memoryForm textarea').value = '**Browser memory**'; document.querySelector('#memoryForm').requestSubmit()"
  );
  await waitUntil(
    () =>
      evaluate(
        "document.querySelector('#memoryRecords strong') && document.querySelector('#memoryRecords .markdown-body strong')?.textContent === 'Browser memory'"
      ),
    'memory rendered'
  );
  await evaluate("document.querySelector('[data-studio-tab=usage]').click()");
  await waitUntil(
    () => evaluate("document.querySelector('#studioContent')?.innerText.includes('300 token')"),
    'usage rendered'
  );
  await evaluate("document.querySelector('[data-studio-tab=replay]').click()");
  await waitUntil(
    () =>
      evaluate(
        "document.body.classList.contains('replaying') && document.querySelector('#replayRange')"
      ),
    'office replay active'
  );
  await evaluate(
    "document.querySelector('#replayRange').value = document.querySelector('#replayRange').max; document.querySelector('#replayRange').dispatchEvent(new Event('input'))"
  );
  assert.equal(
    await evaluate("document.querySelector('#replayFrame').innerText.includes('Accepted')"),
    true
  );
  await evaluate("document.querySelector('#replayLive').click()");
  assert.equal(await evaluate("document.body.classList.contains('replaying')"), false);
  await evaluate("document.querySelector('[data-studio-tab=templates]').click()");
  await waitUntil(
    () => evaluate("!!document.querySelector('#templateForm')"),
    'team template visible'
  );
  await evaluate(
    "document.querySelector('#templateForm [name=name]').value = 'Browser team'; document.querySelector('#templateForm').requestSubmit()"
  );
  const teamTemplate = await waitUntil(
    () => company.studio.templates().find(({ name }) => name === 'Browser team'),
    'custom template saved'
  );
  await evaluate("document.querySelector('#closeOfficeTool').click()");
  await evaluate(
    "document.querySelector('#ceoDesk').click(); document.querySelector('#missionOptions').open = true"
  );
  await waitUntil(
    () =>
      evaluate(
        `Array.from(document.querySelector('#teamTemplate').options).some(option => option.value === ${JSON.stringify(teamTemplate.id)})`
      ),
    'custom template available in mission form'
  );
  await evaluate(`(() => {
    const form = document.querySelector('#createForm');
    form.elements.project.value = ${JSON.stringify(project)};
    form.elements.goal.value = 'Scheduled browser mission';
    form.elements.templateId.value = ${JSON.stringify(teamTemplate.id)};
    form.elements.autonomy.value = 'semi';
    form.elements.autonomy.dispatchEvent(new Event('change'));
    form.elements.priority.value = 'high';
    form.elements.scheduledFor.value = '2099-01-01T12:00';
    form.elements.recurrence.value = 'weekly';
    form.requestSubmit();
  })()`);
  const scheduled = await waitUntil(
    () => company.list().find(({ goal }) => goal === 'Scheduled browser mission'),
    'mission scheduled in office'
  );
  assert.equal(scheduled.status, 'Scheduled');
  assert.equal(scheduled.priority, 'high');
  assert.equal(scheduled.teamTemplate.id, teamTemplate.id);
  await evaluate("document.querySelector('#missionsNav').click()");
  await waitUntil(
    () =>
      evaluate(
        "document.querySelector('#companyOperations').innerText.includes('Scheduled browser mission')"
      ),
    'company queue shows scheduled mission'
  );
  await evaluate(
    "document.querySelector('#companyOperations .operations-row select').value = 'low'; document.querySelector('#companyOperations .operations-row select').dispatchEvent(new Event('change'))"
  );
  await waitUntil(() => company.get(scheduled.id).priority === 'low', 'priority updated');
  await evaluate("document.querySelector('#actions button').click()");
  await waitUntil(
    () => company.get(scheduled.id).status === 'Cancelled',
    'scheduled mission cancelled'
  );
  await evaluate("document.querySelector('#closeOfficeTool').click()");
  assert.equal(
    await evaluate(
      "document.querySelector('#officeMap canvas') === window.originalOfficeCanvas && !document.querySelector('#officeView').hidden"
    ),
    true
  );
  console.log(
    'Office browser acceptance passed: Phase 2 office, Phase 3 Studio and replay, Phase 4 templates, runtimes, scheduling and priority.'
  );
  console.log('Screenshot:', join(root, 'office.png'));
} finally {
  socket?.close();
  child.kill();
  server.close();
  company.close();
}
