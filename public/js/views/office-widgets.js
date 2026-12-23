import { byId, escapeHtml } from '../dom.js';
import { renderKanban } from './kanban.js';
import { renderDelivery } from './delivery.js';
import { markdownElement } from '../markdown.js';
import { renderOperations } from './operations.js';

const ACTION_BUTTONS = {
  'Awaiting approval': [
    ['start', 'Duyệt & chạy'],
    ['cancel', 'Dừng mission']
  ],
  Scheduled: [['cancel', 'Hủy lịch']],
  Queued: [['cancel', 'Dừng mission']],
  Blocked: [
    ['start', 'Thử lại'],
    ['cancel', 'Dừng mission']
  ],
  Paused: [
    ['start', 'Chạy lại sau khi kiểm tra tiến trình cũ'],
    ['cancel', 'Dừng mission']
  ],
  Running: [['cancel', 'Dừng']],
  Acceptance: [
    ['approve', 'Nghiệm thu & áp dụng'],
    ['changes', 'Yêu cầu sửa'],
    ['cancel', 'Dừng mission']
  ],
  Accepted: [['continue', 'Tiếp tục phát triển']],
  'Changes requested': [['start', 'Chạy lại']]
};

function renderSummary(mission, tasks) {
  byId('summary').hidden = !mission;
  const done = tasks.filter((task) => task.status === 'Done').length;
  const running = [...tasks, ...(mission?.collaborations || [])].filter(
    (task) => task.status === 'Working'
  ).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) + '%' : '—';

  const metrics = [
    ['Tiến độ', progress],
    ['Agent đang làm', running],
    ['Lượt thực thi', mission?.attempts ?? 0]
  ];

  byId('summary').innerHTML = metrics
    .map(
      ([label, value]) => `
    <div class="metric">
      <span class="muted">${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `
    )
    .join('');
}

function renderHistory(store, onSelect) {
  const buttons = store.visibleMissions.map((mission) => {
    const button = document.createElement('button');
    button.textContent = mission.goal;
    if (mission.status === 'Cancelled') button.textContent += ' · Đã hủy';
    button.className = mission.id === store.selectedId ? 'selected' : '';
    button.onclick = () => onSelect(mission.id);
    return button;
  });

  const idle = document.createElement('button');
  idle.textContent = 'Văn phòng';
  idle.className = store.selectedId ? '' : 'selected';
  idle.onclick = () => onSelect(null);
  byId('history').replaceChildren(idle, ...buttons);
}

function renderTeam(agents, roster) {
  byId('team').innerHTML = agents
    .map(
      ([role, title, department]) => `
    <div class="metric">
      <span class="pill">${escapeHtml(department)}</span>
      <strong>${escapeHtml(role)}</strong>
      ${roster[role] && roster[role] !== role ? `<p><b>${escapeHtml(roster[role])}</b></p>` : ''}
      <p>${escapeHtml(title)}</p>
    </div>
  `
    )
    .join('');
}

function renderMissionHeading(mission) {
  byId('missionTitle').textContent = mission
    ? 'Mission ' + mission.id.slice(0, 8)
    : 'Chưa có mission';
  byId('status').textContent = mission?.status || 'Ready';
  const version = mission?.decisionVersion || 0;
  const decisionBadge = byId('decisionBadge');
  decisionBadge.hidden = !version;
  decisionBadge.textContent = version
    ? 'v' +
      version +
      (version > (mission.appliedDecisionVersion || 0) ? ' · Chờ áp dụng' : ' · Đã áp dụng')
    : '';
  byId('goal').textContent = mission ? mission.goal : 'Văn phòng của bạn';
  byId('projectPath').textContent =
    mission?.project || 'Tạo mission mới để COO lập đội và đề xuất kế hoạch.';
}

function renderActions(mission, onAction) {
  const buttons = (ACTION_BUTTONS[mission?.status] || []).map(([name, label]) => {
    const button = document.createElement('button');
    button.className = name === 'start' ? 'primary' : '';
    button.textContent = label;
    button.onclick = () => onAction(name);
    return button;
  });

  byId('actions').replaceChildren(...buttons);
}

function renderEvents(events) {
  const rows = events
    .slice()
    .reverse()
    .map((event) => {
      const row = document.createElement('div');
      row.className = 'event';

      const time = document.createElement('time');
      time.textContent = new Date(event.time).toLocaleTimeString();
      const type = document.createElement('b');
      type.textContent = event.type;

      row.append(time, type, markdownElement(event.message));
      return row;
    });

  byId('events').replaceChildren(...rows);
}

export function renderOfficeWidgets(store, { onSelect, onAction, onTask, onPriority }) {
  const mission = store.selectedMission;
  const tasks = mission?.tasks || [];

  renderSummary(mission, tasks);
  renderHistory(store, onSelect);
  renderTeam(store.agents, store.roster);
  renderMissionHeading(mission);
  renderActions(mission, onAction);
  renderKanban(
    store.blockedOnly ? tasks.filter((task) => ['Blocked', 'Review'].includes(task.status)) : tasks,
    store.selectedTaskId,
    onTask
  );
  renderEvents(mission?.events || []);
  renderDelivery(mission);
  renderOperations(store, onSelect, onPriority);
}
