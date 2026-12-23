import { AgentRole, isReviewRole } from '../domain/agents.js';
import { TaskStatus } from '../domain/status.js';
import { getTaskMessages } from '../domain/mission-communication.js';

function getInstructions(role) {
  if (role === AgentRole.PM) {
    return 'Read project, establish acceptance criteria and integration contract for FE and BE.';
  }

  if (isReviewRole(role)) {
    return 'Independently inspect the integrated files and run permitted checks. Return PASS on the first line only if verified; otherwise FAIL. Provide evidence and actionable findings.';
  }

  return 'Implement your assigned specialization. Coordinate using the handoffs. Run applicable tests and summarize changed files and evidence.';
}

export function buildTaskPrompt(mission, task, memories = []) {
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
    'Task: ' + task.title,
    'Specialist profile: ' + (task.profile?.name || task.role),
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
    'Use direct messages only for your assigned work. Avoid quoting private messages in shared handoffs.',
    getInstructions(task.role)
  ].join('\n');
}
