# Agent Company

Agent Company is a local Windows workspace for coordinating specialist coding agents from an interactive 3D office. Create a mission, configure its team and plan, follow its progress, and review the proposed changes before publishing them to your project.

## Quick start

Requirements are Windows, Node.js 24 or later, Git, a WebGL-capable browser, and Codex CLI signed in for real missions. The CLI may be installed separately or supplied by the VS Code Codex extension. Set `AGENT_COMPANY_CODEX` to the full executable path if automatic detection fails.

```powershell
git clone https://github.com/nqkhanh298/agent-company.git
cd agent-company
npm ci
.\start.cmd
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The server binds to loopback. `PORT` overrides the port and `AGENT_COMPANY_DATA` selects the local data directory, which defaults to `data/`.

## Run a mission

1. Click the CEO desk and choose a dedicated project folder with the Windows folder picker.
2. Describe the desired outcome and approve the proposed team.
3. Follow the agents in the office. Open Work, Swarm, and Messages using the dock, or click an agent to inspect its task.
4. Review the integrated changes and accept them to apply them to the source folder.

Agents work on snapshots and up to two tasks can run concurrently across the company. Work continues through QA and independent review until the mission is ready for acceptance, you stop it, or the scheduler detects a blocker. Repeated rejection of identical integrated files is reported as stalled work.

Open Team in the office dock to configure specialist profiles, manage scoped memory, inspect token usage and estimated cost, or replay past mission events. See the [Phase 3 guide](docs/phase3.md).

The Work tool includes company-wide mission coordination. The CEO can select a priority, start time, recurrence, autonomy level, and team template when creating a mission. Runtime choices include Codex, Claude Code, and Gemini CLI, subject to the local installation and authentication. See the [Phase 4 guide](docs/phase4.md).

## Continue on another computer

The [Company expansion plan](docs/company-expansion.md) describes Groups B–E and includes a mission objective for using Agent Company to develop its next version.

A clone includes the source, lockfile, operating instructions, and engineering handoff. Start with [AGENTS.md](AGENTS.md) and [the roadmap](docs/roadmap.md). Then run `npm ci`, `npm run format:check`, and `npm test`. Tell the next agent to read `AGENTS.md` and continue from the first open roadmap item requested.

Mission history, SQLite, workspace snapshots, local logs, and Codex credentials are machine-local. Copy project folders separately if you need them. To move mission state, stop the app, back up its entire data directory, restore it separately, and account for absolute Windows project paths before resuming or publishing a mission.

See [Contributing](CONTRIBUTING.md), [Architecture](docs/architecture.md), and [Development](docs/development.md). Released under the [MIT License](LICENSE).
