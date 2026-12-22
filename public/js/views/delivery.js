import { byId, escapeHtml } from '../dom.js';

function renderFile(file) {
  const label = file.type + ' · ' + file.file;
  const before = file.before ?? file.beforeHash ?? '—';
  const after = file.after ?? file.afterHash ?? '—';

  return `<details>
    <summary>${escapeHtml(label)}</summary>
    <div class="comparison">
      <div>Trước<pre>${escapeHtml(before)}</pre></div>
      <div>Sau<pre>${escapeHtml(after)}</pre></div>
    </div>
  </details>`;
}

export function renderDelivery(mission) {
  const container = byId('delivery');

  if (!mission || !['Acceptance', 'Accepted'].includes(mission.status)) {
    container.replaceChildren();
    return;
  }

  const status =
    mission.status === 'Accepted'
      ? 'Đã áp dụng vào project'
      : 'Bản tích hợp đang chờ CEO nghiệm thu';

  container.innerHTML = `<div class="delivery">
    <h2>Bàn giao</h2>
    <p>${escapeHtml(status)}</p>
    <p>${escapeHtml(mission.files.length)} file thay đổi</p>
    ${(mission.report || []).map(renderFile).join('')}
    <p>Chi tiết kiểm tra và usage có trong từng run.</p>
  </div>`;
}
