import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { buildEnvironment, stopProcess } from '../runtime/codex-runtime.js';

function npmCli() {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    ...(process.env.PATH || '')
      .split(delimiter)
      .map((directory) => join(directory, 'node_modules', 'npm', 'bin', 'npm-cli.js'))
  ];
  const file = candidates.find(
    (candidate) => candidate?.endsWith('npm-cli.js') && existsSync(candidate)
  );
  if (!file) throw Error('npm CLI not found');
  return file;
}

function execute(directory, args, label, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const env = buildEnvironment();
    env.AGENT_COMPANY_DATA = join(directory, 'data', 'host-state');
    delete env.PORT;
    const child = spawn(process.execPath, args, {
      cwd: directory,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    const capture = (chunk) => {
      output = (output + chunk).slice(-6000);
    };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    const stop = () => stopProcess(child);
    signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) stop();
    child.once('error', (error) => {
      signal.removeEventListener('abort', stop);
      reject(error);
    });
    child.once('close', (code) => {
      signal.removeEventListener('abort', stop);
      if (signal.aborted) return reject(new Error('Host checks cancelled'));
      resolve({ label, code, output: output.replace(/(?:sk-|Bearer )[\w-]+/g, '[redacted]') });
    });
  });
}

/** Run only after explicit CEO authorization, on a disposable artifact copy. */
export async function runHostChecks(directory, signal) {
  const npm = npmCli();
  const tests = join(directory, 'tests');
  const browserTests = existsSync(tests)
    ? readdirSync(tests)
        .filter((name) => /^[a-z0-9-]+-browser\.mjs$/.test(name))
        .sort()
    : [];
  if (!existsSync(join(directory, 'package-lock.json')) || !browserTests.length)
    throw Error('Host checks need a package-lock.json and tests/*-browser.mjs harness');
  const commands = [
    ['npm ci', [npm, 'ci']],
    ['npm run format:check', [npm, 'run', 'format:check']],
    ['npm test', [npm, 'test']],
    ...browserTests.map((name) => ['node tests/' + name, [join('tests', name)]])
  ];
  const results = [];
  for (const [label, args] of commands) {
    const result = await execute(
      directory,
      args,
      label,
      AbortSignal.any([signal, AbortSignal.timeout(300000)])
    );
    results.push(result);
    if (result.code !== 0) break;
  }
  return results;
}
