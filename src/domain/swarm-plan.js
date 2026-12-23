import { AgentRole, agents, isImplementationRole } from './agents.js';
import { TaskStatus } from './status.js';

const { PM, FE, BE, QA, REVIEWER } = AgentRole;
const frontendPattern =
  /front.?end|\bfe\b|\bui\b|giao diện|button|nút|css|dashboard|landing|trang web/i;
const backendPattern =
  /back.?end|\bbe\b|\bapi\b|database|backend|máy chủ|đăng nhập|server|dữ liệu|logic/i;
const completeProductPattern =
  /trò chơi|\bgame\b|rắn săn mồi|(?:xây dựng|tạo|phát triển)\s+(?:một\s+)?(?:ứng dụng|phần mềm)|\b(?:build|create|develop)\s+(?:an?\s+)?(?:app|application)\b/i;

function selectRoles(goal) {
  const needsFrontend = frontendPattern.test(goal);
  const needsBackend = backendPattern.test(goal);

  if (
    completeProductPattern.test(goal) ||
    (needsFrontend && needsBackend) ||
    (!needsFrontend && !needsBackend)
  )
    return [PM, FE, BE, QA, REVIEWER];
  if (needsFrontend) return [FE, REVIEWER];
  return [BE, QA, REVIEWER];
}

function getDependencies(role, roles) {
  switch (role) {
    case PM:
      return [];
    case QA:
      return roles.filter(isImplementationRole);
    case REVIEWER:
      return roles.filter((candidate) => candidate !== REVIEWER);
    default:
      return roles.includes(PM) ? [PM] : [];
  }
}

function getReason(role) {
  if (role === REVIEWER) return 'Kiểm tra độc lập bản tích hợp';
  if (role === QA) return 'Kiểm chứng chức năng';
  return 'Chuyên môn phù hợp mục tiêu';
}

export function plan(goal, teamRoles) {
  const roles = teamRoles || selectRoles(goal);
  return roles.map((role, index) => ({
    id: role,
    role,
    title: agents.find((agent) => agent[0] === role)[1],
    reason: getReason(role),
    dependencies: getDependencies(role, roles),
    status: TaskStatus.BACKLOG,
    runs: [],
    index
  }));
}

export function validate(tasks) {
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const hasReviewer = tasks.some((task) => task.role === REVIEWER);
  const hasImplementer = tasks.some((task) => isImplementationRole(task.role));

  if (tasksById.size !== tasks.length || !hasReviewer || !hasImplementer) {
    throw new Error('Invalid swarm');
  }

  const visited = new Set();
  const visiting = new Set();

  function visit(taskId) {
    if (!tasksById.has(taskId) || visiting.has(taskId)) {
      throw new Error('Invalid dependency: ' + taskId);
    }
    if (visited.has(taskId)) return;

    visiting.add(taskId);
    for (const dependencyId of tasksById.get(taskId).dependencies) {
      visit(dependencyId);
    }
    visiting.delete(taskId);
    visited.add(taskId);
  }

  for (const task of tasks) visit(task.id);
}
