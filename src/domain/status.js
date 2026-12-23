export const MissionStatus = Object.freeze({
  AWAITING_APPROVAL: 'Awaiting approval',
  SCHEDULED: 'Scheduled',
  QUEUED: 'Queued',
  RUNNING: 'Running',
  CANCELLING: 'Cancelling',
  CANCELLED: 'Cancelled',
  PAUSED: 'Paused',
  BLOCKED: 'Blocked',
  ACCEPTANCE: 'Acceptance',
  ACCEPTED: 'Accepted',
  CHANGES_REQUESTED: 'Changes requested'
});

export const TaskStatus = Object.freeze({
  BACKLOG: 'Backlog',
  READY: 'Ready',
  WORKING: 'Working',
  REVIEW: 'Review',
  DONE: 'Done',
  BLOCKED: 'Blocked'
});

export const RunStatus = Object.freeze({
  ...TaskStatus,
  INTERRUPTED: 'Interrupted'
});

export const MissionAction = Object.freeze({
  START: 'start',
  CANCEL: 'cancel',
  APPROVE: 'approve',
  CHANGES: 'changes',
  CONTINUE: 'continue'
});
