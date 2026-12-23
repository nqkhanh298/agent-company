import { execute as executeCodex } from './codex-runtime.js';
import { executeExternal } from './external-runtime.js';

export function execute(options) {
  const runtime = options.runtime || 'codex';
  if (runtime === 'codex') return executeCodex(options);
  if (['claude', 'gemini'].includes(runtime)) return executeExternal(runtime, options);
  throw new Error('Unknown runtime: ' + runtime);
}
