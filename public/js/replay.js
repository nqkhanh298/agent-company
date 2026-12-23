// Older records have event messages but no state snapshots. Only reconstruct known transitions.
export function replayMission(mission, index) {
  const events = mission.events.slice(0, index + 1);
  const tasks = mission.tasks.map((task) => ({ ...task, status: 'Backlog', runs: [] }));
  let status = 'Awaiting approval';
  for (const event of events) {
    if (event.state) {
      status = event.state.status;
      for (const task of tasks) {
        task.status = event.state.tasks.find(({ id }) => id === task.id)?.status || 'Backlog';
      }
      continue;
    }
    const task = tasks.find(({ id }) => id === event.taskId);
    if (event.type === 'mission.started') status = 'Running';
    if (event.type === 'mission.delivered') status = 'Acceptance';
    if (event.type === 'ceo.approve') status = 'Accepted';
    if (event.type === 'mission.interrupted') status = 'Paused';
    if (event.type === 'mission.cancelling') status = 'Cancelling';
    if (event.type === 'mission.stopped')
      status =
        event.message.includes('cancel') || status === 'Cancelling' ? 'Cancelled' : 'Blocked';
    if (event.type === 'ceo.changes') status = 'Changes requested';
    if (task && event.type === 'run.started') task.status = 'Working';
    if (task && event.type === 'run.finished') task.status = event.message;
    if (task && event.type === 'run.failed') task.status = 'Blocked';
  }
  return { ...mission, status, tasks, events };
}
