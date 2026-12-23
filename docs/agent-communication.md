# Agent communication

Open **Messages → Agent conversation** in the Office to see who asked, who replied, and which questions are pending. Conversation entries are stored with the mission in SQLite and appear in its activity history. The agent inspector also links to the conversation.

PM, FE, BE, QA, Reviewer, and COO share the same mission-scoped mailbox. Codex and Claude Code runs receive MCP tools to list colleagues, send notes and questions, read the inbox, reply, and wait briefly for a reply. Agents check at task boundaries and checkpoints. A live reply is available to the caller in the same run when the recipient uses the tool in time. The wait returns early for incoming questions and is bounded to 20 seconds. [Codex MCP](https://developers.openai.com/codex/mcp/) · [Claude CLI](https://code.claude.com/docs/en/cli-reference)

Unanswered questions at a batch boundary trigger a separate read-only consultation using the existing dispatcher. This includes unassigned members and COO. COO's normal scheduling rules remain deterministic. Consultation results cannot approve a delivery. A completed task that missed a reply and its downstream dependencies are scheduled again. If an assigned implementer flags a needed code change in a reply, the scheduler returns that implementation task to the queue and refreshes dependent review evidence. Consultations can answer questions and send notes. New questions belong to normal task runs.

Gemini uses structured final-output records and receives earlier messages in its next prompt. It has no live inbox tools in this implementation. Agents should treat the conversation as reference material and independently verify any acceptance evidence.

`src/application/agent-mailbox.js` owns message routing and follow-up. `src/infrastructure/runtime/mailbox-bridge.js` creates a per-run local IPC capability used by the stdio tool process. The transport has no HTTP endpoint and exposes only the mailbox associated with the current mission and role.

The default tests cover two live mailbox clients using a simulated runtime, all six roles, inactive consultations, conversation isolation, reciprocal waits, and the real local MCP subprocess transport. The Chrome suite covers the Office conversation tab with a simulated runtime. Authenticated CLI tool selection requires a separate live integration check.
