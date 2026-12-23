import { escapeHtml } from '../dom.js';

const builtInIds = new Set(['web', 'game', 'research', 'devops']);

export function renderTeamTemplates(container, state, save) {
  const { profiles, templates, active } = state;
  const roles = Object.keys(active);
  container.innerHTML = `
    <p class="muted">Chọn đội chuyên môn khi giao mission hoặc thiết kế đội riêng. Mỗi đội cần ít nhất một agent triển khai và Reviewer độc lập.</p>
    <form id="templateForm" class="studio-form">
      <label>Đội mẫu <select name="template"></select></label>
      <label>Tên đội <input name="name" required maxlength="80"></label>
      <label>Chỉ dẫn chung <textarea name="guidance" rows="3" maxlength="4000"></textarea></label>
      <div id="templateRoles"></div>
      <button class="primary" type="submit">Lưu đội mẫu tùy chỉnh</button>
    </form>`;
  const form = container.querySelector('form');
  const fields = form.elements;
  fields.template.replaceChildren(
    new Option('+ Tạo đội mới', ''),
    ...templates.map(({ id, name }) => new Option(name, id))
  );
  const roleContainer = form.querySelector('#templateRoles');
  roleContainer.innerHTML = roles
    .map(
      (role) => `
    <div class="template-role">
      <label><span><input type="checkbox" data-role="${escapeHtml(role)}"> ${escapeHtml(role)}</span></label>
      <select data-profile="${escapeHtml(role)}" aria-label="Hồ sơ ${escapeHtml(role)}"><option value="">Hồ sơ đang kích hoạt</option>
        ${profiles
          .filter((profile) => profile.role === role)
          .map(
            (profile) =>
              `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name + ' · ' + (profile.runtime || 'codex'))}</option>`
          )
          .join('')}
      </select>
    </div>`
    )
    .join('');
  const boxes = [...roleContainer.querySelectorAll('[data-role]')];
  const profileSelect = (role) =>
    [...roleContainer.querySelectorAll('[data-profile]')].find(
      (select) => select.dataset.profile === role
    );
  const fill = () => {
    const template = templates.find(({ id }) => id === fields.template.value);
    fields.name.value = template
      ? template.name + (builtInIds.has(template.id) ? ' Custom' : '')
      : '';
    fields.guidance.value = template?.guidance || '';
    for (const box of boxes) {
      const role = box.dataset.role;
      box.checked = template ? template.roles.includes(role) : true;
      profileSelect(role).value = template?.profiles[role] || '';
      profileSelect(role).disabled = !box.checked;
    }
  };
  fields.template.onchange = fill;
  for (const box of boxes)
    box.onchange = () => {
      profileSelect(box.dataset.role).disabled = !box.checked;
    };
  fill();
  form.onsubmit = (event) => {
    event.preventDefault();
    const selectedRoles = boxes.filter((box) => box.checked).map((box) => box.dataset.role);
    const selected = fields.template.value;
    save(form, {
      id: selected && !builtInIds.has(selected) ? selected : undefined,
      name: fields.name.value,
      guidance: fields.guidance.value,
      roles: selectedRoles,
      profiles: Object.fromEntries(selectedRoles.map((role) => [role, profileSelect(role).value]))
    });
  };
}
