import { byId, escapeHtml, showToast } from '../dom.js';
import { renderMarkdown } from '../markdown.js';
import { summarizeUsage } from '../usage.js';
import { replayMission } from '../replay.js';
import { taskStatus } from './mission-display.js';
import { renderTeamTemplates } from './team-templates.js';
import { OrganizationView } from './organization.js';

const number = (value) => value.toLocaleString();
const money = (value) => (value == null ? '—' : '$' + value.toFixed(6));
const option = (value, label) => new Option(label, value);
const scopeNames = {
  company: 'Công ty',
  project: 'Project',
  agent: 'Agent',
  employee: 'Nhân viên',
  mission: 'Mission'
};

export class StudioView {
  constructor(api, store, onReplay) {
    this.api = api;
    this.store = store;
    this.onReplay = onReplay;
    this.tab = 'profiles';
    this.state = null;
    this.profileId = '';
    this.replayIndex = 0;
    this.content = byId('studioContent');
    this.organization = new OrganizationView(api, this.content);
    for (const button of byId('studioTools').querySelectorAll('[data-studio-tab]')) {
      button.onclick = () => this.open(button.dataset.studioTab);
    }
  }

  async open(tab = this.tab, role) {
    this.stopReplay();
    this.tab = tab;
    const request = Symbol();
    this.openRequest = request;
    try {
      const [state, organization] = await Promise.all([
        this.api.studio(),
        tab === 'organization'
          ? this.api.organization()
          : tab === 'memory'
            ? this.api.organization().catch(() => null)
            : null
      ]);
      if (this.openRequest !== request || this.store.openPanel !== 'team') return;
      this.state = state;
      if (organization) this.organization.load(organization, state.profiles);
      if (role) this.profileId = this.state.active[role] || '';
      this.render();
    } catch (error) {
      showToast(error.message);
    }
  }

  close() {
    this.openRequest = null;
    this.stopReplay();
  }

  stopReplay() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.store.replay) this.onReplay(null);
  }

  update() {
    if (this.store.openPanel !== 'team' || !this.state) return;
    if (this.tab === 'usage') this.renderUsage();
    if (this.tab === 'replay' && this.replayMissionId !== this.store.selectedId) {
      this.stopReplay();
      this.renderReplay();
    }
  }

  render() {
    byId('team').hidden = this.tab !== 'overview';
    this.content.hidden = this.tab === 'overview';
    for (const button of byId('studioTools').querySelectorAll('[data-studio-tab]')) {
      button.classList.toggle('selected', button.dataset.studioTab === this.tab);
    }
    if (this.tab === 'profiles') this.renderProfiles();
    if (this.tab === 'organization') this.organization.render();
    if (this.tab === 'templates')
      renderTeamTemplates(this.content, this.state, (form, input) =>
        this.mutate(form, () => this.api.saveTemplate(input))
      );
    if (this.tab === 'memory') this.renderMemory();
    if (this.tab === 'usage') this.renderUsage();
    if (this.tab === 'replay') this.renderReplay();
  }

  async mutate(form, operation, after) {
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach((button) => (button.disabled = true));
    try {
      this.state = await operation();
      if (this.store.openPanel === 'team' && form.isConnected) {
        after?.();
        this.render();
      }
      showToast('Đã lưu.');
    } catch (error) {
      showToast(error.message);
    } finally {
      buttons.forEach((button) => (button.disabled = false));
    }
  }

  renderProfiles() {
    const { profiles, active } = this.state;
    this.content.innerHTML = `
      <p class="muted">Tạo hồ sơ chuyên môn và chọn nhân viên cho mỗi vị trí. Hồ sơ được áp dụng khi lập mission mới. COO điều phối bằng scheduler.</p>
      <form id="profileForm" class="studio-form">
        <label>Hồ sơ <select id="profileSelect"></select></label>
        <label>Vai trò <select name="role"></select></label>
        <label>Tên nhân viên <input name="name" required maxlength="80"></label>
        <label>Runtime <select name="runtime"><option value="codex">Codex CLI</option><option value="claude">Claude Code</option><option value="gemini">Gemini CLI</option></select></label>
        <label>Model <input name="model" placeholder="Mặc định theo runtime" maxlength="100"></label>
        <p class="muted runtime-help">Runtime cần được cài đặt và đăng nhập trên máy. Claude xử lý file trong chế độ restricted; Gemini chạy sandbox.</p>
        <label>Chỉ dẫn chuyên môn <textarea name="instructions" rows="4" maxlength="8000"></textarea></label>
        <label>Kỹ năng và phương pháp <textarea name="skills" rows="3" maxlength="2000"></textarea></label>
        <label class="compact-label"><span><input type="checkbox" name="estimate"> Ước tính chi phí USD / 1 triệu token</span></label>
        <div class="studio-rates">
          <label>Input <input name="input" type="number" min="0" step="any"></label>
          <label>Cached input <input name="cachedInput" type="number" min="0" step="any"></label>
          <label>Output <input name="output" type="number" min="0" step="any"></label>
        </div>
        <div class="studio-actions"><button class="primary" type="submit">Lưu hồ sơ</button>
        <button type="button" id="activateProfile">Chọn cho mission mới</button></div>
      </form>`;
    const form = byId('profileForm');
    const select = byId('profileSelect');
    select.replaceChildren(
      option('', '+ Tạo hồ sơ mới'),
      ...profiles.map((profile) =>
        option(
          profile.id,
          profile.role + ' · ' + profile.name + (active[profile.role] === profile.id ? ' ✓' : '')
        )
      )
    );
    select.value = profiles.some(({ id }) => id === this.profileId)
      ? this.profileId
      : profiles[0]?.id || '';
    const fields = form.elements;
    fields.role.replaceChildren(...Object.keys(active).map((role) => option(role, role)));
    const syncRates = () => {
      for (const key of ['input', 'cachedInput', 'output']) {
        fields[key].disabled = !fields.estimate.checked;
        fields[key].required = fields.estimate.checked;
      }
      fields.model.required = fields.estimate.checked;
    };
    const fill = () => {
      this.profileId = select.value;
      const profile = profiles.find(({ id }) => id === select.value);
      fields.role.value = profile?.role || 'FE';
      fields.role.disabled = !!profile;
      fields.runtime.value = profile?.runtime || 'codex';
      for (const key of ['name', 'model', 'instructions', 'skills'])
        fields[key].value = profile?.[key] || '';
      fields.estimate.checked = !!profile?.rates;
      for (const key of ['input', 'cachedInput', 'output'])
        fields[key].value = profile?.rates?.[key] ?? '';
      syncRates();
      byId('activateProfile').disabled = !profile || active[profile.role] === profile.id;
    };
    select.onchange = fill;
    fields.estimate.onchange = syncRates;
    fill();
    form.onsubmit = (event) => {
      event.preventDefault();
      const input = Object.fromEntries(new FormData(form));
      input.role = fields.role.value;
      input.id = select.value || undefined;
      input.rates = fields.estimate.checked
        ? Object.fromEntries(
            ['input', 'cachedInput', 'output'].map((key) => [key, fields[key].valueAsNumber])
          )
        : null;
      const known = new Set(profiles.map(({ id }) => id));
      this.mutate(
        form,
        () => this.api.saveProfile(input),
        () => {
          this.profileId = input.id || this.state.profiles.find(({ id }) => !known.has(id))?.id;
        }
      );
    };
    byId('activateProfile').onclick = () =>
      this.mutate(form, () => this.api.activateProfile(select.value));
  }

  renderMemory() {
    const { memories, profiles } = this.state;
    const employees = this.organization.state?.employees || [];
    this.content.innerHTML = `
      <p class="muted">Ghi lại quy tắc và kinh nghiệm. Agent nhận các ghi chú đúng phạm vi trong lượt thực thi tiếp theo.</p>
      <form id="memoryForm" class="studio-form">
        <label>Phạm vi <select name="scope">${Object.entries(scopeNames)
          .filter(([key]) => key !== 'employee' || employees.length)
          .map(([key, label]) => `<option value="${key}">${label}</option>`)
          .join('')}</select></label>
        <label id="memoryTargetLabel">Đối tượng <select name="target"></select></label>
        <label>Nội dung <textarea name="text" rows="5" maxlength="4000" required></textarea></label>
        <div class="studio-actions"><button class="primary" type="submit">Lưu ghi chú</button><button type="button" id="newMemory">Ghi chú mới</button></div>
      </form>
      <div id="memoryRecords"></div>`;
    const form = byId('memoryForm');
    const fields = form.elements;
    let editingId;
    const missions = this.store.missions;
    const projects = [
      ...new Map(missions.map((mission) => [mission.project.toLowerCase(), mission])).values()
    ];
    const targets = () => {
      const scope = fields.scope.value;
      const entries =
        scope === 'agent'
          ? profiles.map((profile) => option(profile.id, profile.role + ' · ' + profile.name))
          : scope === 'employee'
            ? employees.map((employee) => option(employee.id, employee.name + ' · ' + employee.id))
            : scope === 'project'
              ? projects.map((mission) => option(mission.id, mission.project))
              : scope === 'mission'
                ? missions.map((mission) => option(mission.id, mission.goal))
                : [];
      fields.target.replaceChildren(...entries);
      if (entries.some(({ value }) => value === this.store.selectedId))
        fields.target.value = this.store.selectedId;
      fields.target.disabled = scope === 'company';
      fields.target.required = scope !== 'company';
      byId('memoryTargetLabel').hidden = scope === 'company';
    };
    fields.scope.onchange = targets;
    targets();
    byId('newMemory').onclick = () => {
      editingId = undefined;
      form.reset();
      targets();
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      this.mutate(form, () =>
        this.api.saveMemory({ ...Object.fromEntries(new FormData(form)), id: editingId })
      );
    };
    const records = byId('memoryRecords');
    for (const note of memories.slice().reverse()) {
      const row = document.createElement('article');
      row.className = 'studio-record';
      const target =
        note.scope === 'agent'
          ? profiles.find(({ id }) => id === note.target)?.name
          : note.scope === 'mission'
            ? missions.find(({ id }) => id === note.target)?.goal
            : note.target;
      row.innerHTML = `<strong>${escapeHtml(scopeNames[note.scope])}</strong> <span class="muted">${escapeHtml(target || '')}</span>
        ${renderMarkdown(note.text)}<div class="studio-actions"><button type="button">Sửa</button><button type="button">Xóa</button></div>`;
      const [edit, remove] = row.querySelectorAll('button');
      edit.onclick = () => {
        if (note.scope === 'employee' && !employees.length) {
          showToast('Không tải được danh sách nhân viên.');
          return;
        }
        editingId = note.id;
        fields.scope.value = note.scope;
        targets();
        fields.target.value =
          note.scope === 'project'
            ? projects.find(
                (mission) => mission.project.toLowerCase() === note.target.toLowerCase()
              )?.id || ''
            : note.target;
        fields.text.value = note.text;
        fields.text.focus();
      };
      remove.onclick = () => this.mutate(row, () => this.api.deleteMemory(note.id));
      records.append(row);
    }
    if (!memories.length) records.textContent = 'Chưa có ghi chú.';
    const project = this.store.selectedMission?.project;
    const history = missions
      .filter((mission) => mission.status === 'Accepted' && mission.project === project)
      .slice(0, 5);
    if (history.length) {
      const section = document.createElement('section');
      section.className = 'studio-record';
      section.innerHTML =
        '<strong>Lịch sử nghiệm thu của project</strong><p class="muted">Được đưa vào các mission tiếp theo cùng project.</p>' +
        history
          .map((mission) => renderMarkdown(mission.goal + '\n\nFile: ' + mission.files.join(', ')))
          .join('');
      records.append(section);
    }
  }

  renderUsage() {
    const filter = this.content.querySelector('#usageScope')?.value || 'mission';
    const missions =
      filter === 'all'
        ? this.store.missions
        : filter === 'project'
          ? this.store.missions.filter(
              (mission) => mission.project === this.store.selectedMission?.project
            )
          : this.store.selectedMission
            ? [this.store.selectedMission]
            : [];
    const rows = summarizeUsage(missions);
    const total = rows.reduce((sum, row) => sum + row.input + row.output, 0);
    const priced = rows.filter(({ cost }) => cost != null);
    const totalsByRole = Object.groupBy(rows, (row) => row.role);
    this.content.innerHTML = `
      <label>Phạm vi <select id="usageScope"><option value="mission">Mission hiện tại</option><option value="project">Project hiện tại</option><option value="all">Toàn công ty</option></select></label>
      <div class="studio-record"><strong>${number(total)} token</strong> · ${rows.length} lượt chạy<br>
        ${rows.filter(({ measured }) => measured).length}/${rows.length} lượt có số liệu · Chi phí ước tính ${priced.length ? money(priced.reduce((sum, row) => sum + row.cost, 0)) : 'Chưa có đơn giá'} (${priced.length}/${rows.length} lượt)
        <p class="muted">Ước tính từ đơn giá đã lưu hoặc chi phí do runtime báo cáo; khác với số tiền thanh toán.</p></div>
      <div class="studio-scroll"><table class="studio-table"><thead><tr><th>Vai trò</th><th>Lượt chạy</th><th>Token ghi nhận</th><th>Thời gian (s)</th><th>USD ước tính</th></tr></thead>
      <tbody>${Object.entries(totalsByRole)
        .map(([role, runs]) => {
          const known = runs.filter((run) => run.cost != null);
          return `<tr><td>${escapeHtml(role)}</td><td>${runs.length}</td><td>${number(runs.reduce((sum, run) => sum + run.input + run.output, 0))}</td><td>${runs.reduce((sum, run) => sum + (run.seconds || 0), 0).toFixed(1)}</td><td>${known.length ? money(known.reduce((sum, run) => sum + run.cost, 0)) : '—'}</td></tr>`;
        })
        .join('')}</tbody></table></div>
      <h3>Chi tiết lượt chạy</h3>
      <div class="studio-scroll"><table class="studio-table"><thead><tr><th>Agent / Mission</th><th>Model</th><th>Input (cache)</th><th>Output</th><th>Thời gian</th><th>USD</th></tr></thead>
      <tbody>${rows
        .map(
          (
            row
          ) => `<tr><td>${escapeHtml(row.profile)}<br><small>${escapeHtml(row.goal)}</small></td><td>${escapeHtml(row.runtime)}<br><small>${escapeHtml(row.model || 'CLI default')}</small></td>
        <td>${row.measured ? number(row.input) + ' (' + number(row.cached) + ')' : '—'}</td><td>${row.measured ? number(row.output) : '—'}</td>
        <td>${row.seconds == null ? '—' : row.seconds.toFixed(1) + 's'}</td><td>${money(row.cost)}</td></tr>`
        )
        .join('')}</tbody></table></div>`;
    byId('usageScope').value = filter;
    byId('usageScope').onchange = () => this.renderUsage();
  }

  renderReplay() {
    const mission = this.store.selectedMission;
    this.replayMissionId = mission?.id || null;
    if (!mission?.events.length) {
      this.content.textContent = 'Chọn mission có lịch sử hoạt động để xem lại.';
      return;
    }
    this.replayEvents = mission.events.slice();
    this.replayIndex = 0;
    this.content.innerHTML = `
      <div class="studio-replay-banner">Replay lịch sử · Chỉ xem lại trạng thái đã ghi nhận</div>
      <p class="muted">${escapeHtml(mission.goal)}</p>
      <label>Timeline <input id="replayRange" type="range" min="0" max="${this.replayEvents.length - 1}" value="0"></label>
      <div class="studio-actions"><button id="replayPrev">◀</button><button id="replayPlay">Phát</button><button id="replayNext">▶</button><button id="replayLive">Về hiện tại</button></div>
      <div id="replayFrame"></div>`;
    const draw = () => {
      const event = this.replayEvents[this.replayIndex];
      const frame = replayMission({ ...mission, events: this.replayEvents }, this.replayIndex);
      byId('replayRange').value = this.replayIndex;
      byId('replayFrame').innerHTML =
        `<p class="muted">${this.replayIndex + 1}/${this.replayEvents.length} · ${escapeHtml(new Date(event.time).toLocaleString())}</p>
        <strong>${escapeHtml(event.type)} ${escapeHtml(event.taskId || '')}</strong>
        <div class="studio-record">${renderMarkdown(event.message)}</div>
        <p>${escapeHtml(frame.status)} · ${frame.tasks.map((task) => escapeHtml(task.role + ': ' + taskStatus(task).label)).join(' · ')}</p>
        ${event.state ? '' : '<small class="muted">Lịch sử cũ: trạng thái được suy ra từ sự kiện.</small>'}`;
      this.onReplay(frame);
    };
    const step = (delta) => {
      this.replayIndex = Math.max(
        0,
        Math.min(this.replayEvents.length - 1, this.replayIndex + delta)
      );
      draw();
    };
    byId('replayRange').oninput = (event) => {
      this.replayIndex = Number(event.target.value);
      draw();
    };
    byId('replayPrev').onclick = () => step(-1);
    byId('replayNext').onclick = () => step(1);
    byId('replayPlay').onclick = () => {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
        byId('replayPlay').textContent = 'Phát';
        return;
      }
      if (this.replayIndex === this.replayEvents.length - 1) this.replayIndex = 0;
      draw();
      byId('replayPlay').textContent = 'Tạm dừng';
      this.timer = setInterval(() => {
        if (this.replayIndex === this.replayEvents.length - 1) {
          clearInterval(this.timer);
          this.timer = null;
          byId('replayPlay').textContent = 'Phát';
        } else step(1);
      }, 1000);
    };
    byId('replayLive').onclick = () => {
      this.stopReplay();
      byId('replayPlay').textContent = 'Phát';
      byId('replayFrame').textContent = 'Đang xem văn phòng trực tiếp.';
    };
    draw();
  }
}
