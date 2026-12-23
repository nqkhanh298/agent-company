import { escapeHtml as esc, showToast } from '../dom.js';

const categories = {
  employees: 'Nhân viên',
  departments: 'Phòng ban',
  positions: 'Chức vụ'
};

function options(records, selected, emptyLabel) {
  return (
    (emptyLabel ? '<option value="">' + esc(emptyLabel) + '</option>' : '') +
    records
      .map(
        ({ id, name }) =>
          `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(name)}</option>`
      )
      .join('')
  );
}

function field(name, label, value, max, multiline = false, required = false) {
  return `<label>${label}${
    multiline
      ? `<textarea name="${name}" maxlength="${max}" rows="3">${esc(value)}</textarea>`
      : `<input name="${name}" maxlength="${max}" value="${esc(value)}" ${required ? 'required' : ''}>`
  }</label>`;
}

function select(name, label, contents, required = false) {
  return `<label>${label}<select name="${name}" ${required ? 'required' : ''}>${contents}</select></label>`;
}

function tree(records, parentKey, kind, selected) {
  const branch = (parent) => {
    const children = records.filter((record) => (record[parentKey] || null) === parent);
    if (!children.length) return '';
    return (
      '<ul>' +
      children
        .map(
          (record) =>
            `<li><button type="button" data-org-kind="${kind}" data-org-id="${esc(record.id)}" aria-pressed="${selected === record.id}">${esc(record.name)} <small>${esc(record.role || '')} · ${esc(record.id)}</small></button>${branch(record.id)}</li>`
        )
        .join('') +
      '</ul>'
    );
  };
  return '<div class="organization-tree"><strong>CEO</strong>' + branch(null) + '</div>';
}

export class OrganizationView {
  constructor(api, content) {
    this.api = api;
    this.content = content;
    this.kind = 'employees';
    this.selected = '';
  }

  load(state, profiles) {
    this.state = state;
    this.profiles = profiles;
  }

  render() {
    const { departments, positions, employees } = this.state;
    const records = this.state[this.kind];
    const record = records.find(({ id }) => id === this.selected) || {};
    this.content.innerHTML = `
      <section id="organizationTools">
        <div class="organization-summary">
          <strong>${employees.filter(({ status }) => status === 'active').length} đang làm việc</strong>
          <span>${departments.length} phòng ban · ${positions.length} chức vụ</span>
        </div>
        <details><summary>Sơ đồ chức vụ</summary>
          ${tree(positions, 'reportsToPositionId', 'positions', this.selected)}
        </details>
        <details><summary>Quan hệ quản lý nhân viên</summary>
          ${tree(
            employees.filter(({ status }) => status === 'active'),
            'managerId',
            'employees',
            this.selected
          )}
        </details>
        <div class="studio-actions" role="group" aria-label="Quản lý tổ chức">
          ${Object.entries(categories)
            .map(
              ([kind, name]) =>
                `<button type="button" data-org-category="${kind}" aria-pressed="${kind === this.kind}">${name}</button>`
            )
            .join('')}
        </div>
        ${this.kind === 'employees' ? `<details open><summary>Danh sách nhân viên (${employees.length})</summary><div class="organization-roster">${employees.map((employee) => `<button type="button" data-org-kind="employees" data-org-id="${esc(employee.id)}" aria-pressed="${this.selected === employee.id}"><strong>${esc(employee.name)} · ${esc(employee.role)}</strong><small>${esc(employee.id)} · ${employee.status === 'retired' ? 'Nghỉ việc' : 'Đang làm việc'}</small></button>`).join('')}</div></details>` : ''}
        <label class="organization-selection">${categories[this.kind]}
          <select id="organizationRecord">${options(
            records.map((item) => ({
              ...item,
              name:
                this.kind === 'employees'
                  ? item.name +
                    ' · ' +
                    item.role +
                    ' · ' +
                    item.id +
                    (item.status === 'retired' ? ' · Nghỉ việc' : '')
                  : item.name
            })),
            this.selected,
            this.kind === 'employees' ? '+ Tuyển dụng' : '+ Tạo mới'
          )}</select>
        </label>
        <form id="organizationForm" class="studio-form">
          ${record.id ? `<p class="organization-identity">ID: ${esc(record.id)}</p>` : ''}
          <fieldset ${record.status === 'retired' ? 'disabled' : ''}>
            ${field('name', 'Tên', record.name, 80, false, true)}
            ${this.fields(record)}
            <div class="studio-actions">
              <button type="submit" class="primary">${record.id ? 'Lưu thay đổi' : this.kind === 'employees' ? 'Tuyển dụng' : 'Tạo mới'}</button>
              ${record.status === 'active' ? '<button type="button" id="retireEmployee">Cho nghỉ việc</button>' : ''}
            </div>
          </fieldset>
          <p id="organizationStatus" role="status"></p>
        </form>
        ${this.kind === 'employees' && record.id ? this.history(record) : ''}
      </section>`;
    const root = this.content.querySelector('#organizationTools');
    for (const button of root.querySelectorAll('[data-org-kind], [data-org-category]')) {
      button.onclick = () => {
        this.kind = button.dataset.orgKind || button.dataset.orgCategory;
        this.selected = button.dataset.orgId || '';
        this.render();
      };
    }
    root.querySelector('#organizationRecord').onchange = (event) => {
      this.selected = event.target.value;
      this.render();
    };
    const form = root.querySelector('form');
    if (this.kind === 'employees') this.bindProfiles(form, record);
    form.onsubmit = (event) => {
      event.preventDefault();
      const input = Object.fromEntries(new FormData(form));
      if (record.id) input.id = record.id;
      for (const key of ['managerId', 'profileId', 'reportsToPositionId']) {
        if (input[key] === '') input[key] = null;
      }
      void this.mutate(root, this.kind, input);
    };
    const retire = root.querySelector('#retireEmployee');
    if (retire)
      retire.onclick = () => {
        if (confirm('Xác nhận cho ' + record.name + ' nghỉ việc?')) {
          void this.mutate(root, 'retire', { id: record.id });
        }
      };
  }

  fields(record) {
    const { departments, positions, employees, roles } = this.state;
    if (this.kind === 'departments')
      return field('responsibilities', 'Trách nhiệm', record.responsibilities, 4000, true);
    if (this.kind === 'positions')
      return [
        select('departmentId', 'Phòng ban', options(departments, record.departmentId), true),
        select(
          'role',
          'Chuyên môn',
          options(
            roles.map((role) => ({ id: role, name: role })),
            record.role
          ),
          true
        ),
        select(
          'reportsToPositionId',
          'Báo cáo cho chức vụ',
          options(
            positions.filter(({ id }) => id !== record.id),
            record.reportsToPositionId,
            'CEO'
          )
        ),
        field('responsibilities', 'Trách nhiệm', record.responsibilities, 4000, true),
        field('authority', 'Quyền hạn', record.authority, 4000, true)
      ].join('');
    return [
      select(
        'positionId',
        'Chức vụ / phân bổ phòng ban',
        options(
          positions.map((position) => ({
            ...position,
            name:
              position.name +
              ' · ' +
              departments.find(({ id }) => id === position.departmentId)?.name
          })),
          record.positionId
        ),
        true
      ),
      select(
        'managerId',
        'Người quản lý',
        options(
          employees
            .filter(
              ({ id, status }) =>
                id !== record.id && (status === 'active' || id === record.managerId)
            )
            .map((employee) => ({ ...employee, name: employee.name + ' · ' + employee.id })),
          record.managerId,
          'CEO'
        )
      ),
      select('profileId', 'Hồ sơ Agent Studio', ''),
      field('seniority', 'Cấp bậc', record.seniority, 80),
      field('appearance', 'Ngoại hình', record.appearance, 2000, true),
      field('skills', 'Kỹ năng', record.skills, 2000, true),
      field('instructions', 'Chỉ dẫn', record.instructions, 8000, true),
      field('communicationStyle', 'Phong cách giao tiếp', record.communicationStyle, 2000, true),
      select(
        'runtime',
        'Runtime',
        options(
          ['codex', 'claude', 'gemini'].map((id) => ({ id, name: id })),
          record.runtime
        )
      ),
      field('model', 'Model', record.model, 100)
    ].join('');
  }

  bindProfiles(form, record) {
    const fields = form.elements;
    const updateProfiles = (selected) => {
      const role = this.state.positions.find(({ id }) => id === fields.positionId.value)?.role;
      fields.profileId.innerHTML = options(
        this.profiles.filter((profile) => profile.role === role),
        selected,
        'Hồ sơ riêng'
      );
    };
    updateProfiles(record.profileId);
    fields.positionId.onchange = () => updateProfiles(fields.profileId.value);
    fields.profileId.onchange = () => {
      const profile = this.profiles.find(({ id }) => id === fields.profileId.value);
      if (profile) {
        for (const key of ['skills', 'instructions', 'model', 'runtime'])
          fields[key].value = profile[key] || (key === 'runtime' ? 'codex' : '');
      }
    };
  }

  history(record) {
    return `<section class="organization-history">
      <h3>Hồ sơ và phân công</h3>
      <p>${record.status === 'retired' ? 'Đã nghỉ việc' : 'Đang làm việc'} · Tuyển dụng ${esc(record.hiredAt)}${record.retiredAt ? ' · Nghỉ việc ' + esc(record.retiredAt) : ''}</p>
      ${(record.assignments || []).map((assignment) => `<div class="studio-record"><strong>${esc(assignment.project)}</strong><p>${esc(assignment.taskId)} · ${esc(assignment.status)} · ${esc(assignment.missionStatus)}</p><small>${esc(assignment.missionId)}</small></div>`).join('') || '<p class="muted">Chưa có phân công.</p>'}
      <p class="muted">COO tự phân công theo chuyên môn và số mission đang mở.</p>
    </section>`;
  }

  async mutate(root, kind, input) {
    const controls = [...root.querySelectorAll('button, input, textarea, select')];
    const enabled = controls.filter((control) => !control.disabled);
    enabled.forEach((control) => (control.disabled = true));
    const status = root.querySelector('#organizationStatus');
    status.textContent = 'Đang lưu…';
    const known = new Set(this.state[this.kind].map(({ id }) => id));
    try {
      const state = await this.api.saveOrganization(kind, input);
      if (root.isConnected) {
        this.state = state;
        this.selected = input.id || state[this.kind].find(({ id }) => !known.has(id))?.id || '';
        this.render();
        this.content.querySelector('#organizationStatus').textContent = 'Đã lưu.';
      }
    } catch (error) {
      status.textContent = error.message;
      showToast(error.message);
    } finally {
      enabled.forEach((control) => (control.disabled = false));
    }
  }
}
