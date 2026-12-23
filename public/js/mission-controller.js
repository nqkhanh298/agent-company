import { ExecutiveView } from './views/executive.js';
import { byId, showToast } from './dom.js';
import { renderOfficeWidgets } from './views/office-widgets.js';
import { renderOffice } from './views/office.js';
import { renderSwarm, drawConnections } from './views/swarm.js';
import { renderInspector } from './views/inspector.js';
import { renderMessages, renderNotices } from './views/messages.js';
import { bindToolWindowDrag } from './office/tool-window.js';
import { StudioView } from './views/studio.js';

const REFRESH_INTERVAL_MS = 1000;
const TOOL_PANELS = [
  ['executiveNav', 'executiveView', 'executive', 'CEO · COO'],
  ['missionsNav', 'missionView', 'management', 'Công việc và bàn giao'],
  ['swarmNav', 'swarmView', 'swarm', 'Swarm'],
  ['messagesNav', 'messagesView', 'messages', 'Messages'],
  ['teamNav', 'teamView', 'team', 'Đội ngũ']
];

export class MissionController {
  constructor(api, store) {
    this.api = api;
    this.executive = new ExecutiveView(this);
    this.store = store;
    this.refreshing = false;
    this.studio = new StudioView(api, store, (frame) => {
      store.replay = frame;
      document.body.classList.toggle('replaying', !!frame);
      this.renderOfficeScene();
    });
  }

  async start() {
    this.bindForm();
    this.bindToolPanels();
    this.bindActionForm();
    this.bindWorkspace();
    this.render();
    await this.refresh();
    this.refreshTimer = setInterval(() => this.refresh(), REFRESH_INTERVAL_MS);
  }

  async refresh() {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      this.store.update(await this.api.list());
    } catch {
      this.store.connected = false;
    } finally {
      this.refreshing = false;
      this.render();
    }
  }

  render() {
    const store = this.store;
    document.body.classList.toggle(
      'has-selection',
      !!(store.selectedTaskId || store.selectedAgent)
    );
    byId('connection').textContent = store.connected
      ? '● Local'
      : '● Mất kết nối' + (store.lastUpdate ? ' ? ' + store.lastUpdate.toLocaleTimeString() : '');
    byId('activityStatus').textContent = store.connected ? '● LIVE' : '○ Offline';
    if (!store.hasChanged()) return;
    const onTask = (taskId, role) => this.selectTask(taskId, role);
    const onAction = (action) => this.performAction(action);
    renderOfficeWidgets(store, {
      onSelect: (id) => this.select(id),
      onAction,
      onTask,
      onPriority: (id, priority) => this.submitAction(id, 'priority', priority)
    });
    this.renderOfficeScene();
    renderSwarm(store, { onTask, onEvent: (id, target) => this.showEvent(id, target) });
    renderInspector(
      store,
      (channel) => this.openChannel(channel),
      (panel) => this.openToolPanel(panel),
      (role) => this.openToolPanel('team', role)
    );
    renderMessages(store, (channel) => this.openChannel(channel));
    renderNotices(store, onTask, onAction);
    this.renderProjects();
    this.studio.update();
    this.executive.render();
    byId('actions')
      .querySelectorAll('button')
      .forEach((button) => (button.disabled = !store.connected));
    byId('messageForm').querySelector('button[type=submit]').disabled =
      !store.connected || !store.selectedMission || store.channel === 'agents';
  }

  renderOfficeScene() {
    renderOffice(this.store, {
      onTask: (taskId, role, missionId) => {
        if (this.store.replay) return;
        if (missionId && missionId !== this.store.selectedId) {
          const mission = this.store.missions.find(({ id }) => id === missionId);
          if (!mission) return;
          if (this.store.projectFilter && this.store.projectFilter !== mission.project)
            this.store.projectFilter = '';
          this.select(missionId);
        }
        this.selectTask(taskId, role);
      },
      onMeeting: () => this.openChannel('meeting'),
      onNewMission: () => {
        this.studio.close();
        byId('createDialog').showModal();
      }
    });
  }

  renderProjects() {
    const select = byId('projectFilter');
    const projects = [...new Set(this.store.missions.map((mission) => mission.project))];
    select.replaceChildren(
      new Option('Tất cả project', ''),
      ...projects.map((project) => new Option(project.split(/[\\/]/).at(-1) || project, project))
    );
    select.value = this.store.projectFilter;
    const templates = byId('teamTemplate');
    const selected = templates.value;
    templates.replaceChildren(
      new Option('COO tự chọn', 'auto'),
      ...this.store.templates.map(({ id, name }) => new Option(name, id))
    );
    if ([...templates.options].some(({ value }) => value === selected)) templates.value = selected;
  }

  select(id) {
    const mission = this.store.missions.find((item) => item.id === id);
    if (mission && this.store.projectFilter && this.store.projectFilter !== mission.project)
      this.store.projectFilter = '';
    this.store.select(id);
    byId('messageText').value = '';
    this.render();
  }

  selectTask(taskId, role = null) {
    this.store.selectTask(taskId, role);
    this.render();
  }

  showEvent(id, target = null) {
    const event = this.store.selectedMission?.events.find((item) => item.id === id);
    if (!event) return;
    this.store.selectTask(target || event.taskId || null, event.detail?.author || 'COO');
    this.store.selectedEventId = event.id;
    this.render();
  }

  openChannel(channel) {
    if (this.store.channel !== channel) byId('messageText').value = '';
    this.store.channel = channel;
    this.openToolPanel('messages');
  }

  openToolPanel(panel, role) {
    const previous = this.store.openPanel;
    if (previous === 'team' && panel !== 'team') this.studio.close();
    const shouldRestoreFocus = !panel && byId('officeToolWindow').contains(document.activeElement);
    this.store.openPanel = panel;
    byId('officeToolWindow').hidden = !panel;
    document.body.classList.remove('drawer-open');
    byId('workspaceDrawer').setAttribute('aria-expanded', 'false');
    byId('officeNav').classList.toggle('selected', !panel);
    for (const [buttonId, viewId, key, label] of TOOL_PANELS) {
      const active = key === panel;
      byId(viewId).hidden = !active;
      byId(buttonId).classList.toggle('selected', active);
      byId(buttonId).setAttribute('aria-expanded', String(active));
      if (active) byId('officeToolTitle').textContent = label;
    }
    this.store.invalidate();
    this.render();
    if (panel === 'team') void this.studio.open(role ? 'profiles' : this.studio.tab, role);
    if (shouldRestoreFocus) {
      const button = TOOL_PANELS.find(([, , key]) => key === previous);
      byId(button?.[0] || 'officeNav').focus();
    }
  }

  async performAction(action) {
    const id = this.store.selectedId;
    if (['approve', 'changes', 'continue'].includes(action)) {
      this.openActionDialog(id, action);
      return;
    }
    await this.submitAction(id, action);
  }

  async submitAction(id, action, feedback) {
    try {
      const mission = await this.api.action(id, action, feedback);
      this.acceptResponse(mission, id);
    } catch (error) {
      showToast(error.message);
    }
  }

  openActionDialog(id, action) {
    const configurations = {
      approve: ['Nghiệm thu nhiệm vụ', 'Áp dụng các thay đổi đã kiểm chứng vào thư mục project.'],
      changes: ['Yêu cầu chỉnh sửa', 'Gửi yêu cầu mới cho đội ngũ hiện tại.'],
      continue: ['Tiếp tục phát triển', 'Tạo mission tiếp theo cho project này.']
    };
    const [title, description] = configurations[action];
    this.pendingAction = { id, action };
    byId('actionDialogTitle').textContent = title;
    byId('actionDialogDescription').textContent = description;
    const needsFeedback = action !== 'approve';
    const feedback = byId('actionFeedback');
    byId('actionFeedbackLabel').hidden = !needsFeedback;
    feedback.required = needsFeedback;
    feedback.disabled = !needsFeedback;
    feedback.value = '';
    feedback.placeholder = action === 'changes' ? 'Cần chỉnh sửa gì?' : 'Mục tiêu tiếp theo?';
    byId('confirmActionDialog').textContent =
      action === 'approve' ? 'Nghiệm thu & áp dụng' : 'Xác nhận';
    byId('actionDialog').showModal();
  }

  bindActionForm() {
    const dialog = byId('actionDialog');
    const close = () => dialog.close();
    byId('closeActionDialog').onclick = close;
    byId('cancelActionDialog').onclick = close;
    dialog.addEventListener('close', () => {
      this.pendingAction = null;
    });
    byId('actionForm').onsubmit = async (event) => {
      event.preventDefault();
      if (!this.pendingAction) return;
      const { id, action } = this.pendingAction;
      const feedback = byId('actionFeedback').value.trim();
      if (action !== 'approve' && !feedback) return;
      dialog.close();
      await this.submitAction(id, action, feedback || undefined);
    };
  }

  acceptResponse(mission, previousId) {
    const missions = this.store.missions.filter((item) => item.id !== mission.id);
    missions.unshift(mission);
    this.store.update({ missions, agents: this.store.agents });
    if (
      mission.status !== 'Cancelled' &&
      (previousId === undefined || this.store.selectedId === previousId)
    )
      this.store.select(mission.id);
    this.render();
  }

  bindForm() {
    const dialog = byId('createDialog');
    const form = byId('createForm');
    byId('newMission').onclick = byId('officeNewMission').onclick = () => dialog.showModal();
    byId('closeDialog').onclick = () => dialog.close();
    this.bindProjectFolderPicker(form);
    const autonomy = byId('missionAutonomy');
    const updateAutonomy = () => {
      byId('autonomyHint').textContent = {
        supervised: 'CEO duyệt kế hoạch và nghiệm thu thay đổi.',
        semi: 'Tự động bắt đầu khi đến lịch. CEO duyệt thay đổi trước khi áp dụng.',
        autonomous:
          'Cho phép tự động áp dụng file vào project sau khi kiểm thử và review độc lập đạt.'
      }[autonomy.value];
      form.querySelector('button[type=submit]').textContent =
        autonomy.value === 'supervised' ? 'Lập kế hoạch' : 'Giao mission tự động';
    };
    autonomy.onchange = updateAutonomy;
    form.addEventListener('reset', () => queueMicrotask(updateAutonomy));
    form.onsubmit = async (event) => {
      event.preventDefault();
      const input = Object.fromEntries(new FormData(form));
      input.aiPlan = !!input.aiPlan;
      input.browserCheck = !!input.browserCheck || !!input.browserText.trim();
      if (input.aiPlan && input.autonomy !== 'supervised') {
        showToast('Chọn Supervised để duyệt kế hoạch AI.');
        return;
      }
      if (input.browserCheck && input.autonomy === 'autonomous') {
        showToast('Chọn chế độ CEO nghiệm thu cho QA Chrome.');
        return;
      }
      if (input.scheduledFor) input.scheduledFor = new Date(input.scheduledFor).toISOString();
      try {
        const mission = await this.api.create(input);
        dialog.close();
        form.reset();
        this.store.projectFilter = '';
        this.acceptResponse(mission);
        if (input.aiPlan || input.browserCheck) this.openToolPanel('executive');
        if (input.aiPlan) await this.executive.ask(input.goal, true);
      } catch (error) {
        showToast(error.message);
      }
    };
    byId('messageForm').onsubmit = async (event) => {
      event.preventDefault();
      const id = this.store.selectedId;
      const channel = this.store.channel;
      const text = byId('messageText').value;
      const kind = byId('decisionMessage').checked ? 'decision' : 'message';
      const submit = event.target.querySelector('button[type=submit]');
      submit.disabled = true;
      try {
        const mission = await this.api.communicate(id, { text, channel, kind });
        if (this.store.selectedId === id && this.store.channel === channel) {
          byId('messageText').value = '';
          byId('decisionMessage').checked = false;
        }
        this.acceptResponse(mission, id);
      } catch (error) {
        showToast(error.message);
      } finally {
        submit.disabled = !this.store.connected || !this.store.selectedMission;
      }
    };
  }

  bindProjectFolderPicker(form) {
    const button = byId('selectProjectFolder');
    const input = byId('projectDirectory');
    const status = byId('folderPickerStatus');
    const submit = form.querySelector('button[type=submit]');
    form.addEventListener('reset', () => {
      status.textContent = 'Chọn thư mục mã nguồn trực tiếp từ máy tính.';
    });

    button.onclick = async () => {
      button.disabled = true;
      submit.disabled = true;
      status.textContent = 'Đang mở hộp thoại chọn thư mục Windows…';
      try {
        const { path } = await this.api.selectFolder(input.value);
        if (path) {
          input.value = path;
          status.textContent = 'Đã chọn thư mục project.';
        } else {
          status.textContent = 'Đã hủy chọn thư mục. Bạn có thể chọn lại.';
        }
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
        submit.disabled = false;
      }
    };
  }

  bindToolPanels() {
    const close = () => this.openToolPanel(null);
    byId('officeNav').onclick = () => {
      if (this.store.selectedMission?.status === 'Cancelled') this.select(null);
      close();
    };
    byId('closeOfficeTool').onclick = close;
    for (const [buttonId, , key] of TOOL_PANELS) {
      byId(buttonId).onclick = () => this.openToolPanel(this.store.openPanel === key ? null : key);
    }
    bindToolWindowDrag(
      byId('officeToolWindow'),
      byId('officeToolWindow').querySelector('.office-tool-header')
    );
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.store.openPanel && !document.querySelector('dialog[open]'))
        close();
    });
  }

  bindWorkspace() {
    byId('workspaceDrawer').onclick = () => {
      const open = document.body.classList.toggle('drawer-open');
      byId('workspaceDrawer').setAttribute('aria-expanded', String(open));
    };
    byId('projectFilter').onchange = (event) => {
      this.store.projectFilter = event.target.value;
      if (!this.store.visibleMissions.some((mission) => mission.id === this.store.selectedId))
        this.store.select(this.store.defaultMissionId);
      this.render();
    };
    byId('departmentFilter').onchange = (event) => {
      this.store.departmentFilter = event.target.value;
      this.render();
    };
    byId('blockedFilter').onchange = (event) => {
      this.store.blockedOnly = event.target.checked;
      this.render();
    };
    byId('clearSelection').onclick = () => this.selectTask(null);
    byId('noticeButton').onclick = () => {
      byId('noticePanel').hidden = !byId('noticePanel').hidden;
    };
    const motion = byId('reduceMotion');
    motion.checked =
      localStorage.getItem('reduceMotion') === 'true' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    const updateMotion = () => {
      document.documentElement.classList.toggle('reduce-motion', motion.checked);
      localStorage.setItem('reduceMotion', String(motion.checked));
    };
    motion.onchange = updateMotion;
    updateMotion();
    window.addEventListener('resize', () => {
      if (this.store.openPanel === 'swarm')
        drawConnections(byId('swarmGraph'), this.store.selectedMission?.tasks || []);
    });
  }
}
