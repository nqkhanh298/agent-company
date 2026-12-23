# Phase 3 office guide

Open Team in the office dock. Agent Studio, Memory, Usage, and Replay are tabs in the same floating window. The selected mission remains the context for project and mission operations.

## Agent Studio

Select an existing profile or create a new specialist profile. Each profile belongs to one of the five executable roles (PM, FE, BE, QA, Reviewer). A role has one active profile for new missions. Activate a profile explicitly after saving it. Clicking a specialist in the office also opens Agent Studio from the inspector.

Profiles contain a display name, model override, specialist instructions, skill and method guidance, and optional token rates. The model is passed as a Codex CLI model argument. Leaving it blank uses the CLI configuration. Skill guidance is included in the task prompt. Installed CLI skills and tools are still resolved by the runtime environment. COO remains the deterministic application coordinator.

Phase 4 adds a runtime selector to specialist profiles, along with team templates and company-wide dispatch. See [Phase 4 guide](phase4.md).

Mission planning snapshots the active profiles on tasks. Profile edits and activation affect subsequent missions; existing missions retain their assigned profiles. Legacy tasks receive a profile when execution resumes. Role selection, dependencies, read-only reviews, and independent acceptance checks follow the existing scheduler.

## Memory

Create, edit, and delete Markdown notes with the following scopes:

| Scope | Retrieval |
| --- | --- |
| Company | Every specialist run |
| Project | Runs in the selected mission's project directory |
| Agent | Runs assigned to the selected specialist profile |
| Mission | Runs in that mission |

Notes are retrieved at the start of each run. The run retains memory reference IDs. Accepted missions in the same project contribute up to five recent goal and published-file summaries. The application retains detailed historical handoffs in mission records. CEO-curated notes capture reusable conventions, technical decisions, and specialist lessons. Current mission requirements and review rules retain precedence.

Project-memory targets use normalized absolute paths. Windows path matching is case-insensitive. Company and agent notes are intentionally available across projects; mission and project notes use their exact scopes. Notes are stored locally in SQLite and included in the data-directory backup procedure.

## Usage and cost

Choose the current mission, current project, or whole company. The panel includes per-role totals and individual runs, with recorded input, cached input, output, elapsed seconds, and estimated USD cost.

The Codex adapter captures token usage from completed turns, including recorded usage preceding a failed run. For an explicit model, optionally set input, cached-input, and output USD rates per million tokens in its profile. The assigned profile carries rates into the run. The estimate uses uncached input at the input rate, cached input at the cached-input rate, and output at the output rate. Missing usage and missing rates are reported as unavailable. Estimates represent recorded token usage and entered prices. Subscription billing and unreported usage are outside the estimate.

## Replay

Select a mission, open Replay, and use the slider, previous/next controls, or Play. The historical office renders the task status at each event and displays its time and Markdown message. Ambient activity is suspended during playback. Return to live mode or close the tool to resume the current office state.

New events include small task and mission status snapshots. Older records use the known event transitions and display an approximation notice. Replay is a read-only view of persisted events and leaves the scheduler, integrated workspace, and CEO acceptance flow independent.

## Implementation and verification

- Domain profile validation and memory matching live in `src/domain/studio.js`.
- `StudioService` owns profile selection and memory retrieval. `StudioRepository` creates the additional SQLite table on startup without altering existing mission records.
- `StudioController` handles same-origin JSON endpoints under `/api/studio`.
- The floating view is implemented in `public/js/views/studio.js`, with pure usage and replay helpers.
- `tests/phase3.test.js` verifies profile persistence, scope isolation, mission snapshots, model propagation to the runtime port, token estimates, replay, and old records.
- `tests/phase2-browser.mjs` exercises profile creation and activation, Markdown memory, usage, replay, and return to the live 3D scene.

Verification uses a simulated runtime. A real Codex model override requires the model to be available to the signed-in CLI account. Model prices are user-supplied.
