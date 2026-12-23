# Phase 4 operations guide

Phase 4 keeps the persistent 3D office and adds company-wide dispatch, priority, scheduling, selectable autonomy, runtime routing, and team templates.

## Multiple projects and dispatch

Open **Work** in the office dock. The company operations panel lists open missions, their priorities, active specialists, waiting tasks, scheduled times, and recurrence. Selecting a mission opens its existing task graph and evidence. Change the priority from the mission row. The office labels identify specialists working on a different project, and clicking a working specialist opens the corresponding mission and task.

The dispatcher shares two execution slots across the whole company. Each specialist role has one station and can run only one task at a time. Dependency-ready tasks wait for both a company slot and their specialist. High priority is dispatched before normal and low priority, with FIFO order within a priority. A running task is allowed to finish or be cancelled. Cancelling a mission removes its waiting tasks and aborts active runs.

Missions for different projects can execute together. Missions targeting the same normalized directory wait until the running mission is stopped or its integrated changes are accepted. The CEO can reject a delivery, request changes, or cancel it to release the project. New missions snapshot the source at execution admission, so queued and scheduled work starts with the latest published files. Old mission snapshots and existing retry behavior are retained. Publication checks file hashes against the original snapshot.

## Scheduling and autonomy

Expand the team, schedule, and autonomy section in the CEO mission form. Choose a team template, priority, optional local start time, and daily or weekly recurrence. Leaving the time blank allows immediate dispatch when authorized and available.

| Mode | Plan and execution | Publication |
| --- | --- | --- |
| Supervised (default) | CEO approves the plan before dispatch | CEO explicitly accepts |
| Semi-autonomous | Creating the mission authorizes execution, subject to the schedule and available station | CEO explicitly accepts |
| Autonomous | Creating the mission authorizes execution, subject to the schedule and available station | Independent review must pass before the application publishes the integrated changes under the CEO's selected autonomy mode |

All modes use specialist dependencies, repair handling, and independent review. A failed review or runtime remains a blocker. A failed automatic publication leaves the mission at acceptance with its diagnostic recorded, so the CEO can resolve the conflict.

Scheduled and queued missions persist in SQLite. The server checks due missions every second while running. A supervised mission must be approved to enter the queue. A previously running mission is recovered as paused after a server interruption and can be retried explicitly.

A recurring mission creates its next occurrence after acceptance. Daily and weekly intervals are 24 hours and seven days, respectively, anchored to the original scheduled time or creation time. Missed intervals are skipped when a mission finishes late. The next occurrence inherits the mission goal, constraints, autonomy, priority, recurrence, and selected template. Each occurrence obtains current specialist profiles and a fresh project snapshot. Supervised occurrences await individual approval. Cancel the latest scheduled, queued, or running occurrence to stop the recurrence chain. A blocked occurrence must be resolved first. The persisted predecessor ID prevents duplicate next occurrences.

## Agent runtimes

In **Team → Agent Studio**, edit or create a specialist profile and choose its runtime. Models and rates are configured per profile. The runtime and model are snapshotted on the mission's assigned profile and recorded on each run.

| Runtime | Requirements and execution |
| --- | --- |
| Codex CLI (default) | Existing authenticated Codex CLI with workspace-write or read-only sandbox |
| Claude Code | Authenticated recent CLI supporting restricted mode. File inspection and editing tools are selected according to role permissions. Command execution is excluded in this adapter on Windows. |
| Gemini CLI | Authenticated CLI with its supported sandbox configured. Implementation uses auto-edit and inspection uses plan mode. |

The adapters resolve native executables on PATH and npm package JavaScript entry points from common npm locations. To specify a path explicitly, set the corresponding environment variable before starting the server:

```powershell
$env:AGENT_COMPANY_CLAUDE = "C:\path\to\claude.exe"
$env:AGENT_COMPANY_GEMINI = "C:\path\to\gemini-cli\dist\index.js"
.\start.cmd
```

Use a native executable or the installed package's actual JavaScript entry point. The adapter invokes a subprocess with argument arrays and passes external-runtime prompts over stdin. Missing executables, invalid JSON results, authentication errors, and unsupported permissions block the mission with a diagnostic. No permission bypass flags are used. If the review requires executing tests, assign a reviewer with an appropriate permitted execution environment. Read-only runs are also checked for changes to the reviewed project files before their answer is accepted.

Usage displays the runtime, recorded tokens, and configured price estimate or runtime-reported USD estimate when available. Claude cache writes are included in input token totals and its reported USD estimate is preferred. Gemini usage is normalized from its model statistics when available. Missing data remains unavailable.

Official runtime references: [Claude Code CLI](https://code.claude.com/docs/en/cli-reference), [Claude permissions](https://code.claude.com/docs/en/permissions), [Claude usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking), [Gemini headless mode](https://geminicli.com/docs/cli/headless/), and [Gemini sandbox](https://geminicli.com/docs/cli/sandbox/).

## Team templates

Open **Team → Team Templates**. Built-in Web Development, Game Development, Research, and DevOps teams contain role-specific collaboration guidance. Select a built-in team as a starting point or create a custom template. Choose the roles and optionally select a specific specialist profile for each role. Leaving a profile unspecified uses the active profile for that role. Custom templates require an implementation specialist and an independent Reviewer. Save the template and select it when creating a mission. The default automatic team selection still uses the COO's existing goal-based planner.

The custom template stores its role composition, selected profiles, and shared guidance in SQLite. The mission snapshots its template and specialist profiles. The existing five executable stations remain PM, FE, BE, QA, and Reviewer.

## Engineering handoff

- `src/domain/operations.js` validates mission options, priority, recurrence, and templates.
- `src/application/company-dispatcher.js` owns company-wide role and slot reservation. `MissionScheduler` still owns dependency batches, repair, and review. `MissionService` owns admission, scheduling, recurrence, and authorized acceptance.
- `src/infrastructure/runtime/runtime-router.js` routes the existing runtime port. `external-runtime.js` adapts external CLI JSON results; the Codex adapter remains the default.
- `StudioService` and `StudioRepository` manage templates alongside profiles and memory.
- `public/js/views/operations.js` renders the company queue; `team-templates.js` renders the template editor. The office scene uses actual working assignments across projects.
- `tests/phase4.test.js` covers priority, global slots, role exclusivity, cancellation, same-project admission, fresh snapshots, schedule persistence, recurrence, autonomy, template assignment, runtime arguments and JSON normalization, and a local subprocess fixture.

Verification: all 24 default tests pass, Prettier passes, and the Chrome acceptance harness covers the new options, runtime selector, template editor, company queue, priority change, and schedule cancellation. These checks use simulated agents or CLI fixtures. Authenticated Claude Code and Gemini CLI integration runs remain unverified because the executables are unavailable in the current test environment.
