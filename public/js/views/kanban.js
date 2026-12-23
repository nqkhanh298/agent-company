import { byId, escapeHtml } from '../dom.js';
import { renderMarkdown } from '../markdown.js';

const COLUMNS = [
  ['Backlog', ['Backlog']],
  ['Ready', ['Ready']],
  ['Working', ['Working']],
  ['Review / Blocked', ['Review', 'Blocked']],
  ['Done', ['Done']]
];

function renderRun(run) {
  const files = run.files?.join(', ') || '—';
  const usage = run.usage ? JSON.stringify(run.usage) : 'Chưa có';

  return `<details><summary>${escapeHtml(run.status)} · ${escapeHtml(run.id.slice(0, 8))}</summary>${renderMarkdown(run.answer || '')}<p>File: ${escapeHtml(files)}</p><p>Usage: ${escapeHtml(usage)}</p></details>`;
}

function renderTask(task, selectedTaskId) {
  return `<article class="task ${selectedTaskId === task.id ? 'is-selected' : ''}">
    <button class="task-select" data-task="${escapeHtml(task.id)}"><b>${escapeHtml(task.role)} · ${escapeHtml(task.status)}</b></button>
    <p>${escapeHtml(task.title)}</p>
    ${task.profile ? `<p class="muted">${escapeHtml(task.profile.name)} · ${escapeHtml(task.profile.runtime || 'codex')} · ${escapeHtml(task.profile.model || 'CLI default')}</p>` : ''}
    <p class="muted">${escapeHtml(task.reason)}</p>
    <p>Phụ thuộc: ${escapeHtml(task.dependencies.join(', ') || '—')}</p>
    ${task.runs.map(renderRun).join('')}
  </article>`;
}

export function renderKanban(tasks, selectedTaskId, onTask) {
  byId('kanban').innerHTML = COLUMNS.map(([label, statuses]) => {
    const cards = tasks.filter((task) => statuses.includes(task.status));

    return `<div class="column">
      <h3>${label}</h3>
      ${cards.map((task) => renderTask(task, selectedTaskId)).join('')}
    </div>`;
  }).join('');
  for (const button of byId('kanban').querySelectorAll('[data-task]'))
    button.onclick = () => onTask(button.dataset.task);
}
