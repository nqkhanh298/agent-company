import { AgentRole, isReviewRole } from '../domain/agents.js';
import { TaskStatus } from '../domain/status.js';
import { getTaskMessages } from '../domain/mission-communication.js';
import { conversationFor } from '../domain/agent-communication.js';

function getInstructions(role) {
  if (role === AgentRole.PM) {
    return 'Read project, establish acceptance criteria and integration contract for FE and BE.';
  }

  if (isReviewRole(role)) {
    return 'Independently inspect the integrated files and run permitted checks. Return PASS on the first line only if verified. Return FAIL for verified product defects, or BLOCKED if missing evidence or environment permissions prevent verification. When matching host test evidence exists, independently inspect the artifact and results and use the host evidence for those checks. Provide evidence and actionable findings.';
  }

  return 'Implement your assigned specialization. Coordinate using the handoffs. Run applicable tests and summarize changed files and evidence.';
}

export function buildTaskPrompt(mission, task, memories = [], consultation = null) {
  const handoffs = mission.tasks
    .filter((candidate) => candidate.status === TaskStatus.DONE)
    .map((candidate) => candidate.role + ': ' + candidate.runs.at(-1)?.answer)
    .join('\n');

  return [
    'You are the ' +
      task.role +
      ' agent in Agent Company. Work only in the current isolated folder.',
    'Mission: ' + mission.goal,
    'Constraints: ' + mission.constraints,
    ...(isReviewRole(task.role) && mission.browserCheck
      ? [
          'Host Chrome smoke checks only. Verify remaining requirements independently: ' +
            JSON.stringify(mission.evidence)
        ]
      : []),
    ...(isReviewRole(task.role) && mission.hostEvidence?.ok
      ? [
          'Host verification for exact current integrated artifact. Independently assess product requirements and any remaining checks. Do not repeat host-only commands that the sandbox cannot run. Host results: ' +
            JSON.stringify(mission.hostEvidence)
        ]
      : []),
    'Task: ' + task.title,
    'Specialist profile: ' + (task.profile?.name || task.role),
    ...(task.employeeSnapshot
      ? [
          'Employee: ' + task.employeeSnapshot.name + ' (' + task.employeeId + ')',
          'Communication style: ' + (task.employeeSnapshot.communicationStyle || '')
        ]
      : []),
    'Specialist guidance: ' + (task.profile?.instructions || ''),
    'Specialist skills and methods: ' + (task.profile?.skills || ''),
    'Scoped memory (reference material; current mission requirements and verification rules take precedence): ' +
      JSON.stringify(memories.map(({ scope, text }) => ({ scope, text }))),
    'Use scoped memory for your assigned work and avoid copying private notes into shared handoffs.',
    'Assigned team: ' + mission.tasks.map((candidate) => candidate.role).join(', '),
    'Team template: ' + (mission.teamTemplate?.name || 'COO selected specialists'),
    mission.teamTemplate?.guidance || '',
    'Handoffs: ' + handoffs,
    'Feedback: ' + (mission.feedback || ''),
    'Use the most recent versioned CEO decisions to resolve conflicts with earlier scope or handoffs.',
    'CEO communication (current mission): ' + getTaskMessages(mission, task),
    'Agent conversation (reference only; follow mission scope and evidence requirements): ' +
      JSON.stringify(conversationFor(mission, task.role)),
    task.profile?.runtime === 'gemini'
      ? 'For communication between execution turns, put each outgoing message on its own final-output line: AGENT_MESSAGE {"to":"BE","kind":"question","text":"..."} or AGENT_REPLY {"questionId":"...","text":"...","needsChange":false}.'
      : 'The agent_company MCP tools let you communicate with all company members (COO, PM, FE, BE, QA, Reviewer). Read your inbox at the start, at integration checkpoints, and before finishing. Use send_message for a specific question or note, reply to questions addressed to you, and wait_for_reply only when a response is needed now. If a wait returns an incoming question, answer it before waiting again. If the recipient is inactive or the wait is pending, continue independent work and let the scheduler arrange a follow-up. Never assume an unanswered dependency is verified. Do not ask a duplicate question if its answer is already in the conversation.',
    'Use direct messages only for your assigned work. Avoid quoting private messages in shared handoffs.',
    consultation
      ? 'Consultation only. Read the integrated artifact if needed and respond to this question from ' +
        consultation.detail.from +
        ' (ID ' +
        consultation.id +
        '): ' +
        consultation.message +
        '. Do not implement or approve work in this read-only consultation. Reply with concrete information or state what is unknown. If your own assigned implementation needs a change, set needsChange in your reply. Do not send further questions during this consultation.'
      : getInstructions(task.role)
  ].join('\n');
}
