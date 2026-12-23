import { byId, escapeHtml } from '../dom.js';
import { agentTask, taskStatus } from './mission-display.js';

const ROOMS = [
  { name: 'Executive', label: 'Điều hành', className: 'executive' },
  { name: 'Product', label: 'Sản phẩm', className: 'product' },
  { name: 'Engineering', label: 'Kỹ thuật', className: 'engineering' },
  { name: 'Quality', label: 'Chất lượng', className: 'quality' }
];

export function officeAssignment(store, role) {
  const selected = store.replay || store.selectedMission;
  if (store.replay) return { mission: selected, task: agentTask(selected, role) };
  const assigned = store.missions.find(
    (mission) =>
      ['Running', 'Cancelling'].includes(mission.status) &&
      (role === 'COO' ||
        agentTask(mission, role)?.status === 'Working' ||
        mission.collaborations?.some((task) => task.role === role && task.status === 'Working'))
  );
  const mission = assigned || selected;
  return {
    mission,
    task:
      mission?.collaborations?.find((task) => task.role === role && task.status === 'Working') ||
      agentTask(mission, role)
  };
}

function renderDesk(role, store) {
  const { mission, task } = officeAssignment(store, role);
  const coordinator =
    role === 'COO' && mission && ['Running', 'Cancelling'].includes(mission.status);
  const { label, tone } =
    coordinator && store.connected
      ? { label: 'Điều phối', tone: 'working' }
      : taskStatus(mission?.status === 'Cancelled' ? undefined : task, store.connected);
  const selected =
    (mission?.id || null) === store.selectedId &&
    (task ? store.selectedTaskId === task.id : store.selectedAgent === role);
  return `<button class="desk-station ${tone} ${selected ? 'is-selected' : ''}" data-role="${escapeHtml(role)}" data-task="${escapeHtml(task?.id || '')}" data-employee-id="${escapeHtml(task?.employeeId || '')}" data-mission="${escapeHtml(mission?.id || '')}">
      <span class="desk-scene" aria-hidden="true"><span class="desk"></span><span class="monitor"></span><span class="chair"></span><span class="character"><span class="character-hair"></span><span class="character-face"></span><span class="character-shirt"></span></span></span>
      <span class="desk-name">${escapeHtml(task?.profile?.name || store.roster[role] || role)}</span>
      <span class="desk-status"><i class="status-dot ${tone}"></i>${escapeHtml(label)}</span>
      ${mission?.id && mission.id !== store.selectedId && tone === 'working' ? `<small>${escapeHtml(mission.project.split(/[\\/]/).at(-1))}</small>` : ''}
    </button>`;
}

function renderFallbackOffice(store, { onTask, onMeeting, onNewMission }) {
  const mission = store.replay || store.selectedMission;
  const filter = byId('departmentFilter');
  filter.innerHTML =
    '<option value="">Tất cả phòng ban</option>' +
    ROOMS.map((room) => `<option value="${room.name}">${room.label}</option>`).join('');
  filter.value = store.departmentFilter;

  const rooms = ROOMS.filter(
    (room) => !store.departmentFilter || room.name === store.departmentFilter
  )
    .map((room) => {
      const agents = store.agents.filter((agent) => agent[2] === room.name);
      const desks = agents.map(([role]) => renderDesk(role, store));
      if (room.name === 'Executive')
        desks.unshift(
          '<button class="ceo-station" id="ceoDesk"><span class="ceo-desk">CEO</span><small>Giao nhiệm vụ</small></button>'
        );
      return `<section class="office-room ${room.className}"><div class="room-label"><span>${room.label}</span><span>${agents.length} AI</span></div><div class="room-desks">${desks.join('')}</div></section>`;
    })
    .join('');

  const waiting = mission?.tasks.filter((task) => ['Backlog', 'Ready'].includes(task.status)) || [];
  const pm = agentTask(mission, 'PM');
  const meetingLabel = pm?.status === 'Working' ? 'PM đang lập hợp đồng' : 'Trao đổi dự án →';
  byId('officeMap').innerHTML =
    rooms +
    (!store.departmentFilter
      ? `<section class="office-room meeting-room"><div class="room-label">Phòng họp</div><button class="meeting-table" id="meetingOpen"><span class="meeting-seats" aria-hidden="true"></span><span>${meetingLabel}</span></button></section><section class="office-room lounge"><div class="room-label">Khu nghỉ</div><div class="lounge-scene" aria-hidden="true"><i></i><b></b><i></i></div><p>${waiting.length ? escapeHtml(waiting.map((task) => task.role).join(', ')) + ' · Đang chờ' : 'Chưa có agent chờ'}</p></section>`
      : '');
  for (const button of byId('officeMap').querySelectorAll('[data-role]')) {
    button.onclick = () =>
      onTask(button.dataset.task || null, button.dataset.role, button.dataset.mission || null);
  }
  const meeting = byId('meetingOpen');
  if (meeting) meeting.onclick = onMeeting;
  const ceo = byId('ceoDesk');
  if (ceo) ceo.onclick = onNewMission;
}

let officeScene;
let loadingScene;
let sceneFailed = false;
let latest;

function updateScene() {
  const { store, callbacks } = latest;
  if (!officeScene) return;
  const filter = byId('departmentFilter');
  if (filter.options.length === 1) {
    filter.innerHTML =
      '<option value="">Tất cả phòng ban</option>' +
      ROOMS.map((room) => `<option value="${room.name}">${room.label}</option>`).join('');
  }
  filter.value = store.departmentFilter;
  const data = store.agents.map(([role, , department]) => {
    const { mission: assignment, task } = officeAssignment(store, role);
    const coordinator =
      role === 'COO' && assignment && ['Running', 'Cancelling'].includes(assignment.status);
    const status =
      coordinator && store.connected
        ? { label: 'Điều phối', tone: 'working' }
        : taskStatus(assignment?.status === 'Cancelled' ? undefined : task, store.connected);
    return {
      role,
      name: task?.profile?.name || store.roster[role] || role,
      connected: store.connected,
      taskId: task?.id,
      employeeId: task?.employeeId,
      missionId: assignment?.id,
      project:
        assignment?.id !== store.selectedId && !store.replay && status.tone === 'working'
          ? assignment?.project.split(/[\\/]/).at(-1)
          : '',
      ...status,
      selected:
        (assignment?.id === store.selectedId &&
          (task ? store.selectedTaskId === task.id : store.selectedAgent === role)) ||
        (!assignment && store.selectedAgent === role),
      hidden: !!store.departmentFilter && department !== store.departmentFilter
    };
  });
  officeScene.update(data, callbacks.onTask, callbacks.onMeeting, callbacks.onNewMission);
  officeScene.activities.update(data, store.missions, !!store.replay);
}

function addCameraControls(scene) {
  const controls = document.createElement('div');
  controls.className = 'office-camera-controls';
  controls.innerHTML =
    '<button title="Thu nhỏ" aria-label="Thu nhỏ">−</button><button title="Phóng to" aria-label="Phóng to">+</button><button title="Xoay góc nhìn" aria-label="Xoay góc nhìn">↻</button><button title="Về góc nhìn ban đầu" aria-label="Về góc nhìn ban đầu">⌂</button>';
  const [minus, plus, rotate, reset] = controls.querySelectorAll('button');
  minus.onclick = () => scene.controls.setZoom(scene.controls.zoom / 1.2);
  plus.onclick = () => scene.controls.setZoom(scene.controls.zoom * 1.2);
  rotate.onclick = () => scene.controls.rotate();
  reset.onclick = () => scene.controls.reset();
  byId('officeView').append(controls);
}

export function renderOffice(store, callbacks) {
  latest = { store, callbacks };
  if (sceneFailed) {
    renderFallbackOffice(store, callbacks);
    return;
  }
  if (officeScene) {
    updateScene();
    return;
  }
  if (!loadingScene) {
    loadingScene = import('../office/scene.js')
      .then(async ({ OfficeScene }) => {
        officeScene = new OfficeScene(byId('officeMap'));
        document.body.classList.add('office-world-ready');
        officeScene.resize();
        updateScene();
        await officeScene.firstFrame;
        addCameraControls(officeScene);
        document.body.classList.remove('office-loading');
      })
      .catch((error) => {
        console.error('Unable to initialize 3D office', error);
        sceneFailed = true;
        document.body.classList.remove('office-world-ready');
        document.body.classList.add('office-fallback');
        renderFallbackOffice(latest.store, latest.callbacks);
        document.body.classList.remove('office-loading');
      });
  }
}
