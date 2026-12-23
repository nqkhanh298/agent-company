# Development guide

## Where to make changes

- Change role selection in `src/domain/swarm-plan.js`.
- Change scheduling, prompts, and retries in `src/application/`.
- Change runtime invocation in `src/infrastructure/runtime/codex-runtime.js`.
- Change snapshot and merge rules in `src/infrastructure/workspace/`.
- Change office layout, character poses, activities, and navigation in `public/js/office/`.
- Change the HUD and floating panels in `public/js/views/`. Register new assets with the HTTP static-file allowlist.
- Render agent evidence and messages through `public/js/markdown.js`. Marked parses Markdown and DOMPurify restricts the resulting HTML to text-formatting elements. Raw HTML is escaped and remote images are excluded.
- Change specialist profiles and scoped memory in `src/domain/studio.js` and `src/application/studio-service.js`. Usage and replay helpers live in `public/js/usage.js` and `public/js/replay.js`.
- Change company-wide slot and role dispatch in `src/application/company-dispatcher.js`, and scheduling, recurrence and mission admission in `src/application/mission-service.js`. Additional runtime adapters are routed by `src/infrastructure/runtime/runtime-router.js`. See [Phase 4](phase4.md).

## Local checks

```sh
npm ci
npm run format:check
npm test
```

The default suite uses simulated runtimes and isolated fixtures. On Windows with Chrome installed, `node tests/phase2-browser.mjs` exercises the office using WebGL, including camera controls, selection, folder-picker responses, and mission actions. `CHROME_PATH` overrides its executable path. `node tests/folder-picker-native.mjs` opens the native dialog for manual verification.

`npm run smoke:real` and `node tests/smoke-http.mjs --decision` use the logged-in Codex CLI and consume usage. `node tests/smoke-http.mjs --mixed` exercises parallel implementation and a QA repair. Browser and mission smoke artifacts are stored under ignored `data/`.

Keep interfaces small and dependency flow directed inward. Use JSDoc for nontrivial contracts and preserve old persisted mission records. Distinguish unit fixtures, simulated runtime tests, and real integration evidence in handoffs.
