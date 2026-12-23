# Architecture

| Layer | Responsibility |
|---|---|
| `src/domain` | Mission lifecycle, task dependencies, roles, and scoped communication |
| `src/application` | Mission service, scheduling, task runs, and event persistence |
| `src/infrastructure` | SQLite repository, Codex CLI adapter, workspace snapshots, and Windows folder picker |
| `src/http` | Loopback HTTP routing, JSON endpoints, and static files |
| `public/js` | Mission store, API client, controller, office scene, and tool panels |

`src/company.js` wires dependencies. `src/server.js` starts the app. Use the repository and runtime interfaces to replace adapters in tests.

Mission state and ordered events are stored together in SQLite. Run workspaces copy the current integrated snapshot. File hashes detect conflicting changes during integration and publication. The original project remains untouched until acceptance.

The mission scheduler submits dependency-ready batches through a company dispatcher. The dispatcher reserves at most two global execution slots and one station per role, ordering waiting tasks by priority. It routes review feedback into repair attempts, stops repeated rejection of identical integrated contents, and starts an independent review before delivery. CEO decisions are versioned and take effect between batches. Direct messages are scoped to their intended task when constructing prompts.

The browser polls the mission API. Three.js renders the persistent office. Canvas 2D draws dependency edges, and HTML provides accessible labels and floating tools. The loading screen stays visible through the first WebGL frame. A 2D office is available if WebGL initialization fails.

Phase 3 uses a separate SQLite studio-record table for specialist profiles, active profile selections, and scoped memory. The application snapshots profiles at mission creation and resolves matching memory at run start. Runtime usage is persisted on runs and events; historical status snapshots support replay through the existing office scene. [Phase 3 guide](phase3.md) describes the contracts and UI.

Phase 4 moves new source snapshots to execution admission and persists scheduled missions, priorities, autonomy, recurring predecessor links, and team templates. The mission service coordinates the same-project admission lock, while the company dispatcher controls cross-project concurrency. Runtime selection is snapshotted on the specialist profile; the runtime router selects a concrete CLI adapter. Autonomous mode explicitly authorizes publication after independent review. See [Phase 4 guide](phase4.md).
