import { byId, escapeHtml } from '../dom.js';
import { taskStatus, taskReason } from './mission-display.js';
import { markdownPreview } from '../markdown.js';

function taskLevels(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const levels = new Map();
  function level(task, path = new Set()) {
    if (levels.has(task.id)) return levels.get(task.id);
    if (path.has(task.id)) return 0;
    const next = new Set([...path, task.id]);
    const depth =
      Math.max(
        -1,
        ...task.dependencies.filter((id) => byId.has(id)).map((id) => level(byId.get(id), next))
      ) + 1;
    levels.set(task.id, depth);
    return depth;
  }
  for (const task of tasks) level(task);
  return levels;
}

export function renderSwarm(store, { onTask, onEvent }) {
  const tasks = store.selectedMission?.tasks || [];
  const levels = taskLevels(tasks);
  const maxLevel = Math.max(0, ...levels.values());
  const graph = byId('swarmGraph');
  const columns = Array.from({ length: maxLevel + 1 }, (_, index) => {
    const cards = tasks
      .filter((task) => levels.get(task.id) === index)
      .map((task) => {
        const { label, tone } = taskStatus(task, store.connected);
        return `<button class="swarm-node ${store.selectedTaskId === task.id ? 'is-selected' : ''}" data-task="${escapeHtml(task.id)}"><span class="node-role">${escapeHtml(task.role)}</span><strong>${escapeHtml(task.title)}</strong><span class="task-state ${tone}"><i class="status-dot ${tone}"></i>${escapeHtml(label)}</span><small>${escapeHtml(markdownPreview(taskReason(store.selectedMission, task)))}</small></button>`;
      })
      .join('');
    return `<div class="swarm-column">${cards}</div>`;
  }).join('');
  graph.innerHTML = tasks.length
    ? `<div class="swarm-canvas" style="--levels:${maxLevel + 1}"><canvas aria-hidden="true"></canvas>${columns}</div>`
    : '<p class="muted">Tạo mission để xem đồ thị phụ thuộc.</p>';
  for (const button of graph.querySelectorAll('[data-task]'))
    button.onclick = () => onTask(button.dataset.task);
  if (tasks.length) requestAnimationFrame(() => drawConnections(graph, tasks));

  const edges = tasks.flatMap((task) =>
    task.dependencies.map((source) => ({ source, target: task.id }))
  );
  const events = (store.selectedMission?.events || [])
    .filter((event) =>
      [
        'run.completed',
        'review.changes_requested',
        'communication.message',
        'communication.decision',
        'decision.applied'
      ].includes(event.type)
    )
    .slice(-12)
    .reverse();
  byId('swarmEdges').innerHTML =
    edges
      .map(
        (edge) =>
          `<button class="edge-link" data-source="${escapeHtml(edge.source)}" data-target="${escapeHtml(edge.target)}">${escapeHtml(edge.source)} → ${escapeHtml(edge.target)} <small>Phụ thuộc</small></button>`
      )
      .join('') +
    events
      .map(
        (event) =>
          `<button class="edge-link event-link" data-event="${escapeHtml(event.id)}">${escapeHtml(event.taskId || event.detail?.author || 'COO')} · ${escapeHtml(event.type)} <small>${escapeHtml(markdownPreview(event.message, 100))}</small></button>`
      )
      .join('');
  for (const button of byId('swarmEdges').querySelectorAll('[data-target]')) {
    button.onclick = () => {
      const allEvents = store.selectedMission?.events || [];
      const source =
        allEvents
          .slice()
          .reverse()
          .find(
            (event) => event.taskId === button.dataset.source && event.type === 'run.completed'
          ) || allEvents.find((event) => event.type === 'mission.planned');
      if (source) onEvent(source.id, button.dataset.target);
      else onTask(button.dataset.target);
    };
  }
  for (const button of byId('swarmEdges').querySelectorAll('[data-event]'))
    button.onclick = () => onEvent(button.dataset.event);
}

export function drawConnections(graph, tasks) {
  const canvas = graph.querySelector('canvas');
  if (!canvas || !canvas.parentElement.offsetWidth) return;
  const region = canvas.parentElement.getBoundingClientRect();
  canvas.width = region.width;
  canvas.height = region.height;
  const context = canvas.getContext('2d');
  if (!context) return;
  const nodes = new Map(
    [...graph.querySelectorAll('[data-task]')].map((node) => [
      node.dataset.task,
      node.getBoundingClientRect()
    ])
  );
  context.lineWidth = 2;
  for (const task of tasks)
    for (const dependency of task.dependencies) {
      const source = nodes.get(dependency);
      const target = nodes.get(task.id);
      if (!source || !target) continue;
      const x1 = source.right - region.left,
        y1 = source.top + source.height / 2 - region.top;
      const x2 = target.left - region.left,
        y2 = target.top + target.height / 2 - region.top;
      context.strokeStyle = '#8aa9cf';
      context.beginPath();
      context.moveTo(x1, y1);
      context.bezierCurveTo((x1 + x2) / 2, y1, (x1 + x2) / 2, y2, x2, y2);
      context.stroke();
      context.fillStyle = '#8aa9cf';
      context.beginPath();
      context.moveTo(x2, y2);
      context.lineTo(x2 - 7, y2 - 4);
      context.lineTo(x2 - 7, y2 + 4);
      context.fill();
    }
}
