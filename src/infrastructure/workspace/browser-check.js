import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { manifest } from './file-snapshot.js';

export async function inspectBrowser(directory, output, signal, expected) {
  const files = manifest(directory);
  if (!Object.hasOwn(files, 'index.html')) throw Error('Thiếu index.html tại thư mục gốc.');
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
  );
  const close = () => browser.close();
  signal.addEventListener('abort', close, { once: true });
  const views = [];
  try {
    for (const [name, width, height] of [
      ['Desktop', 1440, 900],
      ['Mobile', 390, 844]
    ]) {
      signal.throwIfAborted();
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: name === 'Mobile',
        serviceWorkers: 'block'
      });
      const errors = [];
      views.push({ name, width, height, errors });
      const issue = (message) => {
        if (errors.length < 10) errors.push(message.slice(0, 250));
      };
      page.on('console', (msg) => {
        if (msg.type() === 'error') issue(msg.text());
      });
      page.on('pageerror', (error) => issue(error.message));
      page.on('requestfailed', (request) => issue('Network: ' + new URL(request.url()).pathname));
      page.on('response', (response) => {
        if (response.status() >= 400)
          issue('HTTP ' + response.status() + ' ' + new URL(response.url()).pathname);
      });
      await page.context().routeWebSocket('**/*', (socket) => {
        issue('WebSocket');
        socket.close();
      });
      await page.context().route('**/*', (route) => {
        const url = new URL(route.request().url());
        let file;
        try {
          file = decodeURIComponent(url.pathname.slice(1)).split('/').join(sep) || 'index.html';
        } catch {
          return route.abort();
        }
        if (url.origin !== 'https://artifact.test' || !Object.hasOwn(files, file))
          return route.abort();
        return route.fulfill({ path: join(directory, file) });
      });
      await page.goto('https://artifact.test/', { waitUntil: 'networkidle', timeout: 15000 });
      if (!(await page.locator('body').isVisible())) issue('Trang trống');
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
        issue('Tràn chiều ngang');
      if (expected && !(await page.getByText(expected, { exact: false }).first().isVisible()))
        issue('Thiếu nội dung: ' + expected);
      const image = randomUUID() + '.png';
      await page.screenshot({ path: join(output, image), timeout: 10000 });
      views.at(-1).image = image;
      await page.close();
    }
    return views;
  } finally {
    signal.removeEventListener('abort', close);
    await close();
  }
}

export function readEvidence(directory, image) {
  if (!/^[a-f0-9-]{36}\.png$/.test(image)) throw Error('Invalid image');
  return readFileSync(join(directory, image));
}
