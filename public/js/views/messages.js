import { byId, escapeHtml } from '../dom.js';
import { renderMarkdown, markdownPreview } from '../markdown.js';

function channelEvents(mission, channel) {
  const taskId = channel.startsWith('dm:') ? channel.slice(3) : null;
  return mission.events.filter((event) => {
    if (channel === 'agents') return event.type === 'agent.communication';
    if (event.type === 'agent.communication') return false;
    if (event.type.startsWith('communication.')) return event.detail?.channel === channel;
    if (channel === 'meeting')
      return (
        [
          'mission.planned',
          'mission.started',
          'decision.applied',
          'review.changes_requested'
        ].includes(event.type) ||
        (event.taskId === 'PM' && event.type === 'run.completed')
      );
    if (taskId)
      return event.taskId === taskId && ['run.completed', 'run.failed'].includes(event.type);
    return [
      'run.completed',
      'review.changes_requested',
      'mission.delivered',
      'ceo.approve',
      'ceo.changes'
    ].includes(event.type);
  });
}

export function renderMessages(store, onChannel) {
  const mission = store.selectedMission;
  const channels = [
    ['project', '# Dự án'],
    ['meeting', '# Phòng họp'],
    ['agents', '# Agent trao đổi'],
    ...(mission?.tasks || []).map((task) => ['dm:' + task.id, '↳ ' + task.role])
  ];
  if (!channels.some(([id]) => id === store.channel)) store.channel = 'project';
  byId('channels').innerHTML = channels
    .map(
      ([id, title]) =>
        `<button data-channel="${escapeHtml(id)}" class="${id === store.channel ? 'selected' : ''}">${escapeHtml(title)}</button>`
    )
    .join('');
  for (const button of byId('channels').querySelectorAll('[data-channel]'))
    button.onclick = () => onChannel(button.dataset.channel);
  byId('channelTitle').textContent = channels.find(([id]) => id === store.channel)[1];
  const feed = byId('chatFeed');
  const channelMissions =
    mission && store.channel === 'project'
      ? store.missions.filter((candidate) => candidate.project === mission.project)
      : mission
        ? [mission]
        : [];
  const events = channelMissions
    .flatMap((candidate) =>
      channelEvents(candidate, store.channel).map((event) => ({
        ...event,
        missionId: candidate.id
      }))
    )
    .sort((left, right) => left.time.localeCompare(right.time));
  const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
  feed.innerHTML =
    events
      .map((event) => {
        if (event.type === 'agent.communication') {
          const { from, to, kind, replyTo, needsChange } = event.detail;
          const question = mission.events.find(({ id }) => id === replyTo);
          const answered = mission.events.some(
            (item) => item.type === 'agent.communication' && item.detail.replyTo === event.id
          );
          const label =
            kind === 'question'
              ? answered
                ? 'Đã trả lời'
                : 'Chờ trả lời'
              : kind === 'reply'
                ? 'Phản hồi'
                : 'Tin nhắn';
          return `<article class="chat-message agent-conversation"><div class="chat-message-heading"><b>${escapeHtml(from + ' → ' + to)}</b><small>${escapeHtml(new Date(event.time).toLocaleTimeString())}</small></div><span class="pill">${label}</span>${question ? `<p class="form-help">Hỏi: ${escapeHtml(markdownPreview(question.message))}</p>` : ''}${renderMarkdown(event.message)}${needsChange ? '<p class="muted">Yêu cầu cập nhật phần triển khai</p>' : ''}</article>`;
        }
        const author =
          event.detail?.author ||
          event.taskId ||
          (event.type.startsWith('ceo.') || event.type === 'mission.started'
            ? 'CEO'
            : 'COO · hệ thống');
        const version = event.detail?.version ? ' · Quyết định v' + event.detail.version : '';
        const missionLabel = store.channel === 'project' ? ' · ' + event.missionId.slice(0, 8) : '';
        return `<article class="chat-message"><div class="chat-message-heading"><b>${escapeHtml(author + version)}</b><small>${escapeHtml(new Date(event.time).toLocaleString() + missionLabel)}</small></div>${renderMarkdown(event.message)}</article>`;
      })
      .join('') || '<p class="muted">Chưa có trao đổi trong kênh này.</p>';
  if (nearBottom) feed.scrollTop = feed.scrollHeight;
  byId('messageForm').hidden = store.channel === 'agents';
  byId('messageText').disabled = !mission || store.channel === 'agents';
  byId('messageForm').querySelector('button[type=submit]').disabled = !mission;
  const decision = byId('decisionMessage');
  decision.disabled =
    !mission ||
    store.channel.startsWith('dm:') ||
    ['Accepted', 'Cancelled', 'Cancelling'].includes(mission.status);
  if (decision.disabled) decision.checked = false;
  byId('messageHint').textContent =
    store.channel === 'agents'
      ? 'Trao đổi thực tế giữa các thành viên trong mission đang chọn. Câu hỏi chờ được chuyển đến người nhận khi có lượt xử lý.'
      : 'Tin nhắn mới thuộc mission đang chọn và được đưa vào prompt của lượt chạy phù hợp tiếp theo. Quyết định được áp dụng khi nhóm tác vụ đang chạy kết thúc.';
}

export function renderNotices(store, onTask, onAction) {
  const mission = store.selectedMission;
  const notices = [];
  if (mission?.status === 'Awaiting approval')
    notices.push({ label: 'Kế hoạch đang chờ CEO duyệt', action: 'start' });
  if (mission?.status === 'Acceptance') {
    notices.push({ label: 'Bản tích hợp đang chờ nghiệm thu', action: 'approve' });
    const failure = mission.events.at(-1);
    if (failure?.type === 'publication.failed')
      notices.push({ label: markdownPreview(failure.message) });
  }
  if (['Blocked', 'Paused', 'Changes requested'].includes(mission?.status)) {
    const stopped = mission.events
      .slice()
      .reverse()
      .find((event) => ['mission.stopped', 'mission.interrupted'].includes(event.type));
    notices.push({
      label: stopped ? markdownPreview(stopped.message) : mission.status,
      action: 'start'
    });
  }
  for (const task of mission?.tasks || [])
    if (mission.status !== 'Cancelled' && ['Blocked', 'Review'].includes(task.status))
      notices.push({ label: task.role + ' · ' + task.status, taskId: task.id });
  byId('noticeCount').textContent = notices.length;
  byId('notices').replaceChildren(
    ...notices.map((notice) => {
      if (!notice.action && !notice.taskId) {
        const message = document.createElement('p');
        message.textContent = notice.label;
        return message;
      }
      const button = document.createElement('button');
      button.textContent = notice.label;
      button.disabled = !!notice.action && !store.connected;
      button.onclick = () => (notice.taskId ? onTask(notice.taskId) : onAction(notice.action));
      return button;
    })
  );
  if (!notices.length) byId('notices').textContent = 'Không có yêu cầu cần xử lý.';
  byId('messageCount').textContent =
    mission?.events.filter(
      (event) => event.type.startsWith('communication.') || event.type === 'agent.communication'
    ).length || '';
}
