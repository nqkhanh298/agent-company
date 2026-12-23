import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { openMailboxBridge } from './mailbox-bridge.js';

const STDERR_LIMIT = 2000;

export function codexPath() {
  if (process.env.AGENT_COMPANY_CODEX) return process.env.AGENT_COMPANY_CODEX;

  const fromPath = process.env.PATH?.split(';')
    .map((directory) => join(directory, 'codex.exe'))
    .find((path) => existsSync(path));

  if (fromPath) return fromPath;

  const extensions = join(process.env.USERPROFILE || '', '.vscode', 'extensions');
  if (existsSync(extensions)) {
    const candidates = readdirSync(extensions)
      .filter((name) => name.startsWith('openai.chatgpt-'))
      .sort()
      .reverse();

    for (const name of candidates) {
      const path = join(extensions, name, 'bin', 'windows-x86_64', 'codex.exe');
      if (existsSync(path)) return path;
    }
  }

  return 'codex';
}

export function buildEnvironment() {
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
  const git = join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'cmd');
  env[pathKey] = [dirname(process.execPath), git, env[pathKey]].filter(Boolean).join(delimiter);
  return env;
}

export function buildArguments(prompt, readonly, model, bridge) {
  return [
    'exec',
    '--json',
    '--skip-git-repo-check',
    '--no-subagents',
    '--ephemeral',
    '--sandbox',
    readonly ? 'read-only' : 'workspace-write',
    ...(model ? ['--model', model] : []),
    ...(bridge
      ? [
          '-c',
          'mcp_servers.agent_company.command=' + JSON.stringify(bridge.command),
          '-c',
          'mcp_servers.agent_company.args=' + JSON.stringify(bridge.args),
          '-c',
          'mcp_servers.agent_company.required=true',
          '-c',
          'mcp_servers.agent_company.tool_timeout_sec=30'
        ]
      : []),
    prompt
  ];
}

export function stopProcess(child) {
  if (process.platform === 'win32' && child.pid) {
    const killer = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true
    });
    killer.once('error', () => child.kill());
  } else {
    child.kill();
  }
}

function parseEvent(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/**
 * Codex runtime adapter.
 * @param {object} options
 * @param {string} options.cwd
 * @param {string} options.prompt
 * @param {boolean} options.readonly
 * @param {string} [options.model]
 * @param {AbortSignal} [options.signal]
 * @param {Function} options.onEvent
 * @returns {Promise<{answer: string, usage: object|null}>}
 */
export async function execute({ cwd, prompt, readonly, signal, onEvent, model, communication }) {
  const bridge = communication ? await openMailboxBridge(communication) : null;
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(codexPath(), buildArguments(prompt, readonly, model, bridge), {
        cwd,
        env: buildEnvironment(),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let answer = '';
      let usage = null;
      let stderr = '';
      let stopped = false;

      function stop() {
        stopped = true;
        stopProcess(child);
      }

      function cleanup() {
        signal?.removeEventListener('abort', stop);
      }

      signal?.addEventListener('abort', stop, { once: true });
      if (signal?.aborted) stop();

      createInterface({ input: child.stdout }).on('line', (line) => {
        const event = parseEvent(line);
        if (!event) return;

        if (event.type === 'item.completed' && event.item?.type === 'agent_message') {
          answer = event.item.text;
        }
        if (
          event.type === 'turn.completed' &&
          event.usage &&
          Number.isFinite(event.usage.input_tokens) &&
          Number.isFinite(event.usage.output_tokens)
        ) {
          usage = Object.fromEntries(
            ['input_tokens', 'cached_input_tokens', 'output_tokens'].map((key) => [
              key,
              (usage?.[key] || 0) + (event.usage?.[key] || 0)
            ])
          );
        }

        // Store event metadata instead of arbitrary terminal output.
        onEvent({
          type: event.type,
          item: event.item?.type,
          exitCode: event.item?.exit_code,
          threadId: event.thread_id,
          usage: event.type === 'turn.completed' ? usage : undefined
        });
      });

      child.stderr.on('data', (chunk) => {
        stderr = (stderr + chunk).slice(-STDERR_LIMIT);
      });

      child.once('error', (error) => {
        cleanup();
        reject(error);
      });

      child.once('close', (code) => {
        cleanup();

        if (stopped) {
          reject(new Error('Run cancelled'));
        } else if (code !== 0 || !answer) {
          const diagnostic = stderr.replace(/(?:sk-|Bearer )[\w-]+/g, '[redacted]');
          reject(
            new Error(
              'Codex failed (exit ' + code + '). Check CLI login and configuration. ' + diagnostic
            )
          );
        } else {
          resolve({ answer, usage });
        }
      });
    });
  } finally {
    bridge?.close();
  }
}
