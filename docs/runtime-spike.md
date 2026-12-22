# Runtime verification notes

Codex CLI was confirmed on Windows with ChatGPT sign-in. Independent JSONL sessions return run events and token usage. The adapter streams event metadata and invokes read-only sandboxes for planning/review and workspace-write for implementation.

Real smoke missions verified a two-agent change, a mixed FE/BE mission with QA repair, cancellation, and a versioned CEO decision. Interrupted missions are recovered from saved state. A resumed task starts a new runtime session.

On some machines, restricted Codex sessions cannot use loopback or launch a browser. The latest Snake mission surfaced this as `EACCES` despite passing Node.js checks. A separate Chrome harness succeeded. A supported artifact-bound evidence handoff remains open. See [Roadmap](roadmap.md).