# Company expansion plan

## Product vision

Agent Company should behave like a small software company that can organize work, deliver verified software, collaborate across departments, and improve its working practices over time. The human user is the CEO and owns strategic goals, delegation, spending authority, and acceptance decisions. Employees are AI specialists with stable identities, explicit responsibilities, and access to real coding tools.

The persistent 3D office is the company's workspace. People, rooms, and floating tools provide access to actual work, conversations, decisions, and evidence. Office activity follows business events. Ambient activity is visual and independent of execution.

This plan covers the approved Groups B through E (Phases 8–14). Group A (Phases 5–7) supplies the COO planner, executive interface, and host-side browser evidence. Its implementation and outstanding live-runtime checks are recorded in the [roadmap](roadmap.md).

## Delivery sequence

| Group | Phases | Outcome | Depends on |
| --- | --- | --- | --- |
| B — Organization & Project | 8, 9 | Employees, departments, assignment, and long-lived projects | Group A |
| C — Collaboration & Learning | 10, 11 | Conversations, meetings, organizational knowledge, and retrospectives | Group B |
| D — Living Office | 12 | A responsive office that depicts real work and collaboration | Group B and Group C event contracts |
| E — Autonomous Company | 13, 14 | Evidence-based performance, financial controls, and delegated operations | Groups B–D |

Deliver one group at a time through review and CEO acceptance. A group may contain several dependency-ordered missions, each with an independently testable outcome. Confirm priorities with the CEO before moving to the next group. Group D can begin after Group B if Group C's relevant event contracts are agreed.

## Group B — Organization & Project

### B1. Organization

- [ ] Persist departments, positions, reporting relationships, responsibilities, and delegated authority. Support an executive structure with COO, CTO, CPO, CFO and HR responsibilities, and management relationships for specialist employees.
- [ ] Extend the current specialist catalog with CTO, Tech Lead, BA, Designer, DevOps, and other roles as the organization requires them. Provide an editable organizational chart and department tools within the office.
- [ ] Support hiring, configuring, and retiring employees. Preserve their identities, assignments, and history after retirement.
- [ ] Allow multiple employees with the same role and allocation across projects. Validate reporting relationships and authority at the application boundary.

### B2. Employee identity and assignment

- [ ] Give each employee a stable identifier, name, appearance, department, position, seniority, manager, skills, profile instructions, communication style, model, and runtime.
- [ ] Reuse Agent Studio and scoped memory while adding employee-specific memory, work history, capabilities, availability, and current workload. Preserve historical profile snapshots.
- [ ] Let COO select employees from the roster based on required skills, permissions, experience, and free capacity. Explain assignment choices and allow CEO overrides before execution.
- [ ] Evolve task dependencies, dispatcher reservations, mailbox addressing, consultations, runtime prompts, event replay, and office selection to handle distinct employee and task identities. Preserve configured global capacity and prevent a single employee from executing multiple simultaneous assignments.
- [ ] Keep implementers and independent reviewers separate for the artifact being reviewed. Migrate or resolve old role-based mission records without losing the ability to inspect, retry, or accept historical work.

### B3. Long-lived project management

- [ ] Introduce persistent projects linked to source directories and related missions. Support product roadmap, backlog items, milestones, sprints, tasks/subtasks, inter-mission dependencies, due dates, releases, documents, and decisions.
- [ ] Track ownership and progress using actual mission and task states. Show blockers, dependencies, upcoming work, and active assignments across projects.
- [ ] Add office panels for organization, employees, and projects. Preserve office camera, selected mission, and selected task while navigating.
- [ ] Allow CEO to prioritize backlog work, create missions from backlog items, associate work with a milestone or sprint, and accept completed releases. Restore full project context after restart.

Implementation order: establish identity and persistence contracts first, migrate assignment and execution, then build project workflows and office tools. Review the existing role-based plan validator, dispatcher, mailbox, studio, repository and frontend together because identity is shared by all of them.

**Acceptance:** Create two employees in one specialty, assign them appropriate tasks across separate projects within capacity, and demonstrate an independent reviewer. Create a project with a milestone, sprint and backlog item, run its mission to acceptance, and verify progress and assignment history after restart. Exercise retirement, reassignment, cancellation, legacy records, and same-project publication locks. Verify the office flows in Chrome.

## Group C — Collaboration & Learning

### C1. Intelligent communication

- [ ] Extend the mission mailbox to address individual employees and provide project, department, and direct channels with appropriate visibility.
- [ ] Support real questions, replies, handoffs, requests for help, specialist disagreement, proposals, and escalation to managers or CEO. Link conversations to their triggering work and resulting actions.
- [ ] Maintain ordered, persistent messages, delivery state, scope, and thread references. Bound repeated consultation loops and track runtime usage.

### C2. Meetings

- [ ] Support kickoff, sprint planning, standup, technical discussion, emergency meeting, design review, sprint review, and retrospective.
- [ ] Trigger meetings from relevant work events, schedules or explicit CEO requests. Select appropriate participants, assign an agenda, and use real specialist turns under the dispatcher.
- [ ] Capture minutes, proposals, disagreements, decisions, owners, and next actions. Allow the CEO to join, decide escalations, and approve actions that exceed delegation.
- [ ] Create actionable backlog items or tasks from agreed decisions with traceability to the meeting.

### C3. Company knowledge

- [ ] Extend scoped memory into searchable knowledge for the company, departments, projects, and employees. Include CEO preferences, policies, technical decisions, established practices, and lessons from failures.
- [ ] Store authorship, source references, date, scope, validation state, and revision history. Detect conflicting or superseded guidance and allow correction.
- [ ] Retrieve bounded, relevant knowledge for planning and specialist runs while respecting visibility. Preserve company knowledge and employee history across restarts.

### C4. Continuous improvement

- [ ] Generate a retrospective after selected missions or sprints from actual execution, review, QA, cost, and communication evidence.
- [ ] Analyze root causes, recurring failures, rework, and coordination problems. Propose specific process or profile improvements and assign follow-up actions.
- [ ] Validate and approve durable lessons or policies through the appropriate authority. Reuse approved lessons in subsequent relevant work and measure whether the change helped.

Implementation order: communication and participant identity, meeting lifecycle and decisions, knowledge retrieval, then retrospectives. Reuse mailbox, event history, replay, and scoped-memory components.

**Acceptance:** Exercise an employee-to-employee blocker consultation, a meeting with a recorded decision and resulting task, a manager/CEO escalation, and restart recovery. Complete a retrospective linked to test evidence, approve a lesson, and demonstrate that a later mission receives the relevant lesson. Verify visibility, duplicate requests, concurrent waits, cancellation, and usage limits.

## Group D — Living Office

### D1. Environment

- [ ] Expand the office layout to provide CEO and executive areas, meeting rooms, Engineering, Product & Design, QA, server operations, HR, Finance, knowledge/library, and leisure areas. Make layout work for an expanding employee roster.
- [ ] Use readable spatial organization, appropriate furniture, lighting and optional time-of-day variation. Connect rooms to their corresponding business tools.

### D2. Characters and movement

- [ ] Render employee-specific names, appearances, clothing, accessories, and assigned workstations. Support employees sharing a specialty.
- [ ] Improve walking, sitting, standing, typing, conversation, object interaction, and celebration animations. Route around walls, furniture and other employees.
- [ ] Preserve reduced-motion support and usability on machines with limited graphics capability.

### D3. Visualization of real work

- [ ] Map assignment, working, waiting, review, handoff, blocked, meeting, approval and completion events to relevant employee activities.
- [ ] Show conversation bubbles for actual messages, meeting attendance from actual participants, and CEO approval requests. Use workstation displays, progress boards and presentation areas for real project information and evidence.
- [ ] Animate leisure activities independently of scheduling, with zero AI turns triggered solely by ambient behavior.

### D4. CEO interaction

- [ ] Allow employees and rooms to open their appropriate conversation, assignment, meeting, project, or evidence tools.
- [ ] Support summoning an employee or meeting through real business commands, following an employee with the camera, and navigating or zooming into departments.
- [ ] Provide a presentation area for inspecting product previews and verification evidence, alongside appropriate animation and motion settings.
- [ ] Optimize rendering, input responsiveness, pathfinding, WebGL resources, and resize behavior with a larger roster.

Implementation order: consume the stable employee and event contracts, extend scene layout and character rendering, connect real event visualization, then complete interaction and performance verification.

**Acceptance:** Run an actual simulated mission with multiple employee identities and a recorded meeting. Verify that displayed work, participant movement, handoffs, and completion match persisted events. Check navigation, camera preservation, selection, panels, group labels, visibility, reduced motion, fallback, resize, and screenshots on representative desktop and mobile viewports. Confirm that idle movement changes neither assignments nor runtime usage.

## Group E — Autonomous Company

### E1. Performance and HR

- [ ] Compute employee performance from actual assignment history, completion, first-pass review, rework, attributable defects, usage, and verified results. Display supporting evidence and handle insufficient historical data.
- [ ] Track capability by relevant skill and project type. Recommend profile improvements, training, additional hiring, or workload redistribution based on observed bottlenecks and outcomes.
- [ ] Allow COO and authorized managers to balance work using availability, competence, scope, and historical evidence. Preserve independence between implementation and verification.

### E2. Finance and budget

- [ ] Persist company, department, project, employee and mission spending policies. Expose usage and estimated cost per model, task, and employee, with explicit treatment of unknown or unavailable provider charges.
- [ ] Forecast costs with stated assumptions, compare against budgets, and produce warnings and reports.
- [ ] Apply budget limits and concurrent reservations before dispatch, reconcile actual usage, release reservations after failure or cancellation, and preserve accounting through restart.
- [ ] Support authorized model selection based on task difficulty, capabilities, reliability, cost, and budget.

### E3. Autonomous operations

- [ ] Expand existing autonomy to Manual (CEO assigns work), Assisted (AI proposes work for approval), Managed (approved plan executes), Autonomous (COO coordinates within policy), and Executive (CEO supplies objectives, budget, and delegation).
- [ ] Persist explicit policies for permitted planning, task changes, execution, spending, dependency installation, publication and deployment. Enforce the chosen authority through application commands and runtime permissions.
- [ ] Support proactive planning, assignment, blocker handling, rescheduling, periodic checks, and reports based on actual events within the delegated authority.
- [ ] Route decisions outside delegated authority to CEO. Record approvals, decisions, budget actions, and resulting state changes.
- [ ] Provide a reliable company-wide emergency stop that interrupts active execution and prevents queued work, recurrence, or automatic recovery from starting unexpectedly. Resume under explicit CEO control.

Implementation order: reliable metrics and accounting, budget admission and reconciliation, then expanded autonomy and policy enforcement.

**Acceptance:** Run several missions with controlled usage fixtures. Verify metrics against source events, concurrent budget reservations, limit enforcement, cancellation/restart accounting and cost uncertainty. Demonstrate all autonomy levels, scoped authority, escalation, emergency stop, and controlled resumption. Verify that acceptance and deployment follow recorded authorization and independent evidence.

## Shared engineering and acceptance requirements

- Follow [AGENTS.md](../AGENTS.md), [Architecture](architecture.md), [Product](product.md), and [Development](development.md). Use the existing layered ESM architecture, SQLite persistence, runtime ports, and office panels.
- Preserve existing mission history, specialist profiles, communication, replay, scheduling, workspace snapshots, and acceptance workflows. Introduce explicit compatibility handling for new persistence contracts. Keep original source files untouched until authorized publication.
- Record real evidence against the current integrated artifact. Run relevant checks and independent review. Treat missing or failed browser evidence as a blocker when browser verification is required.
- Test normal entry points, concurrency, retries, cancellation, recovery, old persisted records, and impacted existing features. Keep local data, credentials and test artifacts outside Git.
- Record completed checklist items, verification performed, unresolved issues, and the next reproducible step in the roadmap at every handoff.

## Using Agent Company to develop Agent Company

Run the accepted application from one directory and maintain a separate development copy containing the current source and these documents. Use the development copy as the mission's project, so the running application can continue coordinating during the upgrade. Keep each copy's machine-local state separate.

Create a supervised mission from the COO panel, opt into Codex planning, and use the relevant group and subsection below as the objective. The planner currently returns at most one assignment per existing specialist role. For Group B, begin with small dependency-ordered missions compatible with the current planner, then use the accepted identity and assignment changes to expand subsequent planning.

The project has a Node HTTP backend and a Three.js frontend. Use its Node test suite and actual Chrome office acceptance harnesses for verification. Group A's static-root Chrome smoke feature is limited to self-contained static sites. The current application still needs a supported workflow for host-side evidence of full-stack project tests when agents cannot access loopback in their sandbox.

Before trusting the company with a large self-development mission, validate its planner and execution with an isolated small real-Codex mission and inspect the actual evidence. Live runs consume account usage. The CEO approves each mission plan and publication, reviews the integrated diff, and tests the accepted development version in a separate run before replacing the operational version.

### Initial mission objective (Group B)

Copy this objective into the mission creation form and choose the separate development directory.

> Read AGENTS.md, README.md, docs/roadmap.md, docs/company-expansion.md, docs/architecture.md, and the affected source code. Implement the Group B organization and employee identity foundation (B1 and the identity and assignment prerequisites of B2). Propose a dependency-ordered plan that fits the currently supported specialist roles. Preserve independent review and existing mission compatibility. Deliver persistent employee identities, departments, reporting relationships, roster management, and a coherent migration path for role-based assignment. Include the corresponding floating office tools and relevant tests. Report remaining Group B work in the roadmap. Stop for CEO plan approval and explicit acceptance.

After that mission, finish B2's employee-aware execution and communication contracts, then B3. Repeat for Groups C, D and E using their objectives and acceptance criteria above. Choose mission boundaries at coherent, verified implementation increments instead of prescribing a fixed number of AI turns.
