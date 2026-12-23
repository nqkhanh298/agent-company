# Roadmap and handoff

## Current baseline

Phase 1 delivered local mission orchestration, Codex CLI execution, isolated snapshots, SQLite persistence, review, and explicit acceptance. Phase 2 delivered the interactive 3D office as the only workspace, with floating tools for work, Swarm, and messages. The application includes a native Windows folder picker, idle character activities, obstacle-aware routing, and a reduced-motion setting.

Mission creation has no run-count or per-run time limit. Repeated QA rejection of identical files is reported as stalled. Test coverage includes cancellation, restart recovery, old mission records, review repair, and office pathfinding.

Phase 3 adds specialist profile configuration, four memory scopes, run-level usage estimates, and event replay. The default suite also covers clearing cancelled mission selection and restoring the idle office across refreshes. The Chrome office acceptance harness covers all four Phase 3 tabs with a simulated runtime. Real Codex execution with a custom model has not been exercised; the installed CLI recognizes the model flag.

## Open work

- [x] Mission-scoped communication for all six company roles. The default suite verifies live mailbox delivery, deferred consultations, and MCP transport with fixtures. See [Agent communication](agent-communication.md).

- [ ] Add a supported workflow for QA evidence from outside sandboxed agent sessions. A real Snake mission passed Node checks and a separate browser harness, yet remained blocked because the Codex QA sandbox denied loopback with `EACCES`. Record evidence against the exact integrated artifact and enable a subsequent independent review. Keep mission acceptance explicit. The local Snake snapshot and harness are not part of the repository.
- [x] Phase 3. Agent Studio, persistent scoped memory, usage and cost reporting, and event replay. See [Phase 3 guide](phase3.md).
- [x] Phase 4. Multiple active projects, scheduling, more autonomy controls, additional runtimes, and team templates. See [Phase 4 guide](phase4.md). The 24-test suite and Chrome acceptance harness passed. Live Claude Code and Gemini CLI account integration remains to be verified on a machine with both installed.

When asked to continue implementation without a narrower scope, investigate the first open item. Keep each handoff reproducible from a fresh clone and record the verification performed.
