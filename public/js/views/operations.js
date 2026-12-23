import { byId, escapeHtml } from '../dom.js';

const priorityLabels = { low: 'Thấp', normal: 'Bình thường', high: 'Cao' };
const autonomyLabels = {
  supervised: 'Supervised',
  semi: 'Semi-autonomous',
  autonomous: 'Autonomous'
};

export function renderOperations(store, onSelect, onPriority) {
  const { running, waiting, limit } = store.operations;
  const open = store.missions.filter(
    (mission) => !['Accepted', 'Cancelled'].includes(mission.status)
  );
  const container = byId('companyOperations');
  container.innerHTML = `<div class="operations-summary"><strong>${running.length}/${limit} agent đang thực thi</strong><span>${waiting.length} đầu việc chờ · ${new Set(open.map(({ project }) => project)).size} project</span></div>`;
  for (const mission of open) {
    const row = document.createElement('article');
    row.className = 'operations-row' + (mission.id === store.selectedId ? ' is-selected' : '');
    const activeRoles = running
      .filter(({ missionId }) => missionId === mission.id)
      .map(({ role }) => role);
    const waitingRoles = waiting
      .filter(({ missionId }) => missionId === mission.id)
      .map(({ role }) => role);
    row.innerHTML = `<button type="button" class="operation-select"><strong>${escapeHtml(mission.goal)}</strong><small>${escapeHtml(mission.project)}</small></button>
      <div class="operation-meta"><span class="pill">${escapeHtml(mission.status)}</span><span>${escapeHtml(autonomyLabels[mission.autonomy] || 'Supervised')}</span>
      ${mission.scheduledFor ? `<span>${escapeHtml(new Date(mission.scheduledFor).toLocaleString())}</span>` : ''}
      ${mission.recurrence ? `<span>${mission.recurrence === 'daily' ? 'Hằng ngày' : 'Hằng tuần'}</span>` : ''}
      </div>
      <p class="muted">${activeRoles.length ? 'Đang làm: ' + escapeHtml(activeRoles.join(', ')) : ''} ${waitingRoles.length ? 'Chờ: ' + escapeHtml(waitingRoles.join(', ')) : ''}</p>
      <label>Ưu tiên <select aria-label="Độ ưu tiên mission">${Object.entries(priorityLabels)
        .map(([value, label]) => `<option value="${value}">${label}</option>`)
        .join('')}</select></label>`;
    row.querySelector('button').onclick = () => onSelect(mission.id);
    const priority = row.querySelector('select');
    priority.value = mission.priority || 'normal';
    priority.disabled = !store.connected;
    priority.onchange = () => onPriority(mission.id, priority.value);
    container.append(row);
  }
  if (!open.length) container.append('Công ty đang rảnh.');
}
