import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, delimiter, extname, join, resolve } from 'node:path';
import { stopProcess, buildEnvironment } from './codex-runtime.js';
import { openMailboxBridge } from './mailbox-bridge.js';

const packages = { claude: '@anthropic-ai/claude-code', gemini: '@google/gemini-cli' };

function executable(runtime) {
  const configured = process.env['AGENT_COMPANY_' + runtime.toUpperCase()];
  if (configured) {
    if (!existsSync(configured)) throw new Error('Configured ' + runtime + ' executable not found');
    return resolve(configured);
  }
  const paths = (process.env.PATH || '').split(delimiter);
  if (process.env.APPDATA) paths.push(join(process.env.APPDATA, 'npm'));
  for (const directory of paths) {
    const native = join(directory, runtime + (process.platform === 'win32' ? '.exe' : ''));
    if (existsSync(native)) return native;
    const root = join(directory, 'node_modules', packages[runtime]);
    const manifest = join(root, 'package.json');
    if (existsSync(manifest)) {
      const { bin } = JSON.parse(readFileSync(manifest, 'utf8'));
      const entry = typeof bin === 'string' ? bin : bin?.[runtime];
      if (entry && existsSync(join(root, entry))) return join(root, entry);
    }
  }
  throw new Error(
    'Install and authenticate ' + runtime + ' CLI, or set AGENT_COMPANY_' + runtime.toUpperCase()
  );
}

export function externalArguments(runtime, { readonly, model }, bridge = null) {
  const modelArgs = model ? ['--model', model] : [];
  if (runtime === 'claude') {
    return [
      '--print',
      '--output-format',
      'json',
      '--no-session-persistence',
      '--restricted',
      '--strict-mcp-config',
      '--mcp-config',
      JSON.stringify({
        mcpServers: bridge ? { agent_company: { command: bridge.command, args: bridge.args } } : {}
      }),
      ...(bridge ? ['--allowedTools', 'mcp__agent_company__*'] : ['--disallowedTools', 'mcp__*']),
      '--tools',
      readonly ? 'Read,Glob,Grep' : 'Read,Glob,Grep,Edit,Write',
      '--permission-mode',
      readonly ? 'plan' : 'acceptEdits',
      ...modelArgs
    ];
  }
  if (runtime === 'gemini') {
    return [
      '--output-format',
      'json',
      '--sandbox',
      '--approval-mode',
      readonly ? 'plan' : 'auto_edit',
      ...modelArgs
    ];
  }
  throw new Error('Unknown external runtime');
}

export function parseExternalResult(runtime, result) {
  if (runtime === 'claude') {
    const usage = result.usage;
    const measured = Number.isFinite(usage?.input_tokens) && Number.isFinite(usage?.output_tokens);
    return {
      answer: result.result,
      failed: result.is_error || result.subtype !== 'success',
      usage: measured
        ? {
            input_tokens:
              usage.input_tokens +
              (usage.cache_read_input_tokens || 0) +
              (usage.cache_creation_input_tokens || 0),
            cached_input_tokens: usage.cache_read_input_tokens || 0,
            output_tokens: usage.output_tokens
          }
        : null,
      providerCost: Number.isFinite(result.total_cost_usd) ? result.total_cost_usd : null
    };
  }
  const tokens = Object.values(result.stats?.models || {}).map((model) => model.tokens);
  const measured =
    tokens.length > 0 &&
    tokens.every(
      (item) =>
        (Number.isFinite(item?.prompt) || Number.isFinite(item?.input)) &&
        Number.isFinite(item?.candidates)
    );
  return {
    answer: result.response,
    failed: !!result.error,
    usage: measured
      ? {
          input_tokens: tokens.reduce(
            (sum, item) => sum + (item.prompt ?? item.input + (item.cached || 0)),
            0
          ),
          cached_input_tokens: tokens.reduce((sum, item) => sum + (item.cached || 0), 0),
          output_tokens: tokens.reduce(
            (sum, item) => sum + item.candidates + (item.thoughts || 0),
            0
          )
        }
      : null
  };
}

export async function executeExternal(runtime, options) {
  const bridge =
    runtime === 'claude' && options.communication
      ? await openMailboxBridge(options.communication)
      : null;
  try {
    return await new Promise((resolveResult, reject) => {
      if (options.signal?.aborted) return reject(new Error('Run cancelled'));
      const binary = executable(runtime);
      const extension = extname(binary).toLowerCase();
      if (['.cmd', '.bat', '.ps1'].includes(extension)) {
        return reject(
          new Error('Configure the native executable or npm package JavaScript entry point')
        );
      }
      const script = ['.js', '.mjs', '.cjs'].includes(extension);
      const command = script ? process.execPath : binary;
      const args = [...(script ? [binary] : []), ...externalArguments(runtime, options, bridge)];
      const child = spawn(command, args, {
        cwd: options.cwd,
        env: buildEnvironment(),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      let stdout = '';
      let cancelled = false;
      const stop = () => {
        cancelled = true;
        stopProcess(child);
      };
      const cleanup = () => options.signal?.removeEventListener('abort', stop);
      options.signal?.addEventListener('abort', stop, { once: true });
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.resume();
      child.stdin.on('error', () => {});
      child.stdin.end(options.prompt);
      options.onEvent({ type: 'runtime.started', item: runtime });
      child.once('error', (error) => {
        cleanup();
        reject(error);
      });
      child.once('close', (code) => {
        cleanup();
        if (cancelled) return reject(new Error('Run cancelled'));
        let result;
        try {
          result = parseExternalResult(runtime, JSON.parse(stdout));
        } catch {
          return reject(new Error(runtime + ' returned no valid JSON result (exit ' + code + ')'));
        }
        options.onEvent({
          type: 'runtime.completed',
          item: runtime,
          usage: result.usage,
          providerCost: result.providerCost
        });
        if (
          code !== 0 ||
          result.failed ||
          typeof result.answer !== 'string' ||
          !result.answer.trim()
        ) {
          return reject(
            new Error(
              runtime +
                ' failed (exit ' +
                code +
                '). Check CLI login, version, and sandbox configuration.'
            )
          );
        }
        resolveResult({
          answer: result.answer,
          usage: result.usage,
          providerCost: result.providerCost
        });
      });
    });
  } finally {
    bridge?.close();
  }
}
