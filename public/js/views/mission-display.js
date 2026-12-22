export function taskStatus(task, connected = true) {
  if (!connected) return { label: 'Chưa xác định', tone: 'idle' };
  if (task?.status === 'Working' && ['QA', 'Reviewer'].includes(task.role)) {
    return { label: task.role === 'QA' ? 'Đang kiểm thử' : 'Đang review', tone: 'working' };
  }
  const statuses = {
    Working: ['Đang làm', 'working'],
    Ready: ['Sẵn sàng', 'waiting'],
    Backlog: ['Đang chờ', 'waiting'],
    Review: ['Yêu cầu sửa', 'blocked'],
    Blocked: ['Bị chặn', 'blocked'],
    Done: ['Hoàn thành', 'done']
  };
  const [label, tone] = statuses[task?.status] || ['Rảnh', 'idle'];
  return { label, tone };
}

export function taskReason(mission, task) {
  if (!task) return 'Chưa được phân công trong mission này.';
  const failure = mission.events
    .slice()
    .reverse()
    .find(
      (event) =>
        event.taskId === task.id && ['run.failed', 'review.changes_requested'].includes(event.type)
    );
  if (['Blocked', 'Review'].includes(task.status) && failure) return failure.message;
  if (task.status === 'Blocked') {
    const stopped = mission.events
      .slice()
      .reverse()
      .find((event) => ['mission.stopped', 'mission.interrupted'].includes(event.type));
    if (stopped) return stopped.message;
  }
  if (task.status === 'Backlog') {
    const waiting = task.dependencies.filter(
      (id) => mission.tasks.find((candidate) => candidate.id === id)?.status !== 'Done'
    );
    return waiting.length ? 'Chờ ' + waiting.join(', ') : 'Chờ scheduler cấp lượt chạy';
  }
  return task.reason;
}

export function agentTask(mission, role) {
  return mission?.tasks.find((task) => task.role === role);
}
