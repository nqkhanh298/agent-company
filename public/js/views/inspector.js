import { byId, escapeHtml } from '../dom.js';
import { taskStatus, taskReason } from './mission-display.js';
import { renderMarkdown, markdownElement } from '../markdown.js';

export function renderInspector(store, onMessage, onPanel, onStudio) {
  const task = store.selectedTask;
  const mission = store.selectedMission;
  const role = task?.role || store.selectedAgent;
  const consultation = mission?.collaborations?.filter((item) => item.role === role).at(-1);
  const profile = store.agents.find((agent) => agent[0] === role);

  if (!role) {
    byId('taskDetails').innerHTML =
      '<p class="muted">Chọn một nhân viên hoặc task để xem thông tin chi tiết.</p>';
    return;
  }
  const coordinating =
    role === 'COO' && store.connected && ['Running', 'Cancelling'].includes(mission?.status);
  const { label, tone } = coordinating
    ? { label: 'Điều phối', tone: 'working' }
    : taskStatus(consultation?.status === 'Working' ? consultation : task, store.connected);
  const events =
    mission?.events
      .filter(
        (event) =>
          event.taskId === role ||
          (event.type === 'agent.communication' && event.detail?.to === role)
      )
      .slice(-12)
      .reverse() || [];
  const run =
    consultation?.status === 'Working' || !task ? consultation?.runs.at(-1) : task.runs.at(-1);
  const selectedEvent = mission?.events.find((event) => event.id === store.selectedEventId);
  const reason = task ? taskReason(mission, task) : 'Chưa được phân công trong mission này.';
  byId('taskDetails').innerHTML =
    `<div class="inspector-identity"><span class="agent-avatar">${escapeHtml(role.slice(0, 2))}</span><div><h3>${escapeHtml(role)}</h3><p class="muted">${escapeHtml(profile?.[1] || '')}</p></div></div>
    ${task?.employeeId ? `<p class="muted">${escapeHtml(task.employeeSnapshot?.name || role)} · ${escapeHtml(task.employeeId)}</p>` : ''}
    <span class="task-state ${tone}"><i class="status-dot ${tone}"></i>${escapeHtml(label)}</span>
    <h3>Đầu việc</h3><p>${escapeHtml(task?.title || '—')}</p>${renderMarkdown(reason)}
    <h3>Phụ thuộc</h3><p>${escapeHtml(task?.dependencies.join(', ') || '—')}</p>
    <h3>File thay đổi</h3><p>${escapeHtml(run?.files?.join(', ') || '—')}</p>
    <h3>Kết quả gần nhất</h3><div class="run-evidence">${renderMarkdown(run?.answer || 'Chưa có kết quả')}</div>
    <div class="inspector-tools">
      ${mission ? '<button id="agentConversation">Agent trao đổi</button>' : ''}
      ${role !== 'COO' ? '<button id="agentStudio">Agent Studio</button>' : ''}
      ${task ? '<button id="directMessage">Nhắn tin riêng</button><button id="taskSwarm">Luồng phụ thuộc</button>' : ''}
      ${role === 'COO' ? '<button id="cooTasks">Kế hoạch & bàn giao</button>' : ''}
    </div>
    <h3>Sự kiện gần đây</h3>${events.map((event) => `<div class="inspector-event"><small>${escapeHtml(event.type)}</small>${renderMarkdown(event.message)}</div>`).join('') || '<p class="muted">Chưa có sự kiện</p>'}`;
  if (selectedEvent) {
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = selectedEvent.type;
    const body = markdownElement(selectedEvent.message);
    body.classList.add('run-evidence');
    section.append(heading, body);
    byId('taskDetails').prepend(section);
  }
  if (task) byId('directMessage').onclick = () => onMessage('dm:' + task.id);
  if (task) byId('taskSwarm').onclick = () => onPanel('swarm');
  if (role === 'COO') byId('cooTasks').onclick = () => onPanel('management');
  if (role !== 'COO') byId('agentStudio').onclick = () => onStudio(role);
  if (mission) byId('agentConversation').onclick = () => onMessage('agents');
}
