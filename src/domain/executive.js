import { plan, validate } from './swarm-plan.js';
import { boundedText, specialistRoles } from './studio.js';

export function executivePlan(mission, proposal) {
  const assignments = proposal.tasks;
  if (
    !Array.isArray(assignments) ||
    assignments.length > specialistRoles.length ||
    assignments.some((item) => !specialistRoles.includes(item.role))
  )
    throw Error('Invalid roles');
  const roles = assignments.map((item) => item.role);
  if (
    mission.teamTemplate &&
    (mission.teamTemplate.roles.length !== roles.length ||
      mission.teamTemplate.roles.some((role) => !roles.includes(role)))
  )
    throw Error('Team mismatch');
  const tasks = plan(mission.goal, roles);
  for (const task of tasks) {
    const assignment = assignments[task.index];
    task.title = boundedText(assignment.title, 500, true);
    const dependencies = assignment.dependencies ?? [];
    if (!Array.isArray(dependencies) || dependencies.some((role) => !roles.includes(role)))
      throw Error('Invalid dependency');
    task.dependencies = [...new Set([...task.dependencies, ...dependencies])];
  }
  validate(tasks);
  return {
    tasks,
    complexity: boundedText(proposal.complexity, 100, true),
    estimate: boundedText(proposal.estimate, 250, true)
  };
}

export function companyReport(missions) {
  return (
    missions
      .filter((mission) => !['Cancelled', 'Accepted'].includes(mission.status))
      .map((mission) => {
        const done = mission.tasks.filter((task) => task.status === 'Done').length;
        const issue =
          mission.status === 'Blocked'
            ? ' · ' + mission.events.findLast((event) => event.type === 'mission.stopped')?.message
            : '';
        return (
          mission.goal +
          ' · ' +
          mission.status +
          ' · ' +
          done +
          '/' +
          mission.tasks.length +
          ' · ' +
          (mission.priority || 'normal') +
          issue
        );
      })
      .join('\n') || 'Chưa có nhiệm vụ đang mở.'
  );
}

export function localCommand(text) {
  const command = text.toLocaleLowerCase('vi');
  if (/^(tạm dừng|pause)\s*(mission|nhiệm vụ)?$/.test(command)) return { action: 'pause' };
  if (/^(tiếp tục|resume|chạy lại)\s*(mission|nhiệm vụ)?$/.test(command))
    return { action: 'start' };
  const priority = command.match(
    /^(?:đặt |chuyển |tăng |giảm )?(?:độ )?ưu tiên (cao|thấp|bình thường)$/
  );
  if (priority)
    return {
      action: 'priority',
      value: { cao: 'high', thấp: 'low', 'bình thường': 'normal' }[priority[1]]
    };
  if (/^(tiến độ|báo cáo|tổng kết|tình hình)/.test(command)) return { action: 'report' };
}
