import { byId, escapeHtml as escape, showToast } from '../dom.js';

export class ExecutiveView {
  constructor(controller) {
    this.controller = controller;
    this.input = byId('executiveText');
    byId('executiveForm').onsubmit = (event) => {
      event.preventDefault();
      const planning =
        event.submitter === byId('planAI') || !!controller.store.selectedMission?.clarification;
      if (controller.store.selectedMission?.clarification && !this.input.value.trim()) {
        showToast('Nhập câu trả lời cho COO.');
        return;
      }
      const text =
        this.input.value.trim() ||
        (planning ? 'Cập nhật kế hoạch theo tình trạng hiện tại' : 'Báo cáo');
      void this.ask(text, planning);
    };
    byId('delegate').onclick = () => this.create(this.input.value);
    byId('hostCheck').onclick = () => {
      if (
        confirm(
          'Cho phép chạy npm ci, format:check, npm test và các Chrome harness của dự án trên bản sao cô lập bằng quyền máy host?'
        )
      )
        void controller.submitAction(controller.store.selectedId, 'host-check');
    };
    byId('hostRepair').onclick = () => {
      if (confirm('Giao lỗi từ kiểm thử host cho đội triển khai?'))
        void controller.submitAction(controller.store.selectedId, 'host-repair');
    };
    byId('hostStop').onclick = () =>
      void controller.submitAction(controller.store.selectedId, 'host-stop');
    byId('enableBrowser').onclick = () => {
      if (confirm('Kiểm tra index.html trong Chrome trên desktop và mobile trước khi review?'))
        void controller.submitAction(controller.store.selectedId, 'browser');
    };
  }
  create(goal) {
    const form = byId('createForm');
    form.elements.goal.value = goal;
    form.elements.project.value = this.controller.store.selectedMission?.project || '';
    form.elements.aiPlan.checked = true;
    form.elements.autonomy.value = 'supervised';
    form.elements.autonomy.dispatchEvent(new Event('change'));
    byId('createDialog').showModal();
  }
  async ask(text, planning) {
    if (this.busy) return;
    const { store, api } = this.controller;
    const id = store.selectedId;
    if (!id && !/^báo cáo/i.test(text)) {
      this.create(text);
      return;
    }
    this.busy = true;
    for (const button of byId('executiveForm').querySelectorAll('button')) button.disabled = true;
    const status = byId('executiveStatus');
    status.textContent = 'COO đang xử lý…';
    try {
      const result = await api.executive({ id, text, planning });
      await this.controller.refresh();
      if (store.selectedId !== id) return;
      if (this.input.value.trim() === text) this.input.value = '';
      status.textContent = id ? '' : result.reply;
      const command = result.command;
      if (!command || store.openPanel !== 'executive') return;
      const { action, value } = command;
      const labels = {
        start: 'Bắt đầu / tiếp tục',
        pause: 'Tạm dừng',
        decision: 'Gửi quyết định',
        priority: 'Đổi ưu tiên',
        create: 'Tạo nhiệm vụ'
      };
      if (
        store.selectedMission.status !== result.status ||
        !confirm(labels[action] + ' · ' + store.selectedMission.goal + '\n' + value)
      )
        return;
      if (action === 'create') this.create(value);
      else if (action === 'decision')
        await api.communicate(id, { text: value, channel: 'project', kind: 'decision' });
      else await api.action(id, action, value);
      await this.controller.refresh();
    } catch (error) {
      status.textContent = error.message;
      showToast(error.message);
    } finally {
      this.busy = false;
      for (const button of byId('executiveForm').querySelectorAll('button'))
        button.disabled = false;
      if (status.textContent === 'COO đang xử lý…') status.textContent = '';
    }
  }
  render() {
    const { missions, selectedMission: mission } = this.controller.store;
    const blocked = missions.filter((item) => item.status === 'Blocked');
    byId('executiveNav').textContent = 'COO' + (blocked.length ? ' · ' + blocked.length : '');
    byId('executiveNav').classList.toggle('alert', !!blocked.length);
    if (this.controller.store.openPanel !== 'executive') return;
    if (this.id !== mission?.id) {
      this.id = mission?.id;
      this.input.value = '';
      byId('executiveStatus').textContent = '';
    }
    byId('executiveTitle').textContent = mission?.goal || 'Toàn công ty';
    const open = missions.filter((item) => !['Accepted', 'Cancelled'].includes(item.status));
    byId('executiveReport').innerHTML =
      '<strong>' +
      open.length +
      ' đang mở · ' +
      blocked.length +
      ' bị chặn</strong>' +
      open
        .map(
          (item) =>
            '<p>' +
            escape(item.goal) +
            ' · ' +
            escape(item.status) +
            ' · ' +
            item.tasks.filter((task) => task.status === 'Done').length +
            '/' +
            item.tasks.length +
            (item.status === 'Blocked'
              ? ' · ' +
                escape(item.events.findLast((event) => event.type === 'mission.stopped')?.message)
              : '') +
            '</p>'
        )
        .join('');
    const editable = ['Awaiting approval', 'Paused', 'Blocked', 'Changes requested'].includes(
      mission?.status
    );
    byId('planAI').hidden = !editable;
    byId('planAI').textContent = mission?.clarification
      ? 'Trả lời và lập kế hoạch'
      : 'Lập lại kế hoạch bằng AI';
    byId('enableBrowser').hidden = !editable || mission.browserCheck;
    const lastHostEvent = mission?.events.findLast((event) =>
      ['host.started', 'host.verified', 'host.failed'].includes(event.type)
    );
    const runningHost = lastHostEvent?.type === 'host.started';
    byId('hostCheck').hidden = !editable || mission.snapshotPending || runningHost;
    byId('hostRepair').hidden =
      !editable || !mission.hostEvidence || mission.hostEvidence.ok || runningHost;
    byId('hostStop').hidden = !runningHost;
    const host = mission?.hostEvidence;
    const unfinished = mission?.tasks.some(
      (task) => !['QA', 'Reviewer'].includes(task.role) && task.status !== 'Done'
    );
    byId('hostEvidence').innerHTML = mission?.hostCheckRequired
      ? '<strong>Kiểm thử host · ' +
        (runningHost
          ? 'Đang kiểm thử'
          : host?.ok
            ? 'Đã kiểm thử'
            : host
              ? 'Bị chặn'
              : 'Cần kiểm thử') +
        '</strong>' +
        (unfinished
          ? '<p>Tiếp tục để hoàn tất triển khai. Hệ thống sẽ dừng trước QA để bạn chạy kiểm thử host.</p>'
          : '') +
        (host
          ? '<p>' +
            escape(host.version) +
            ' ' +
            escape(host.error || '') +
            '</p>' +
            host.results
              .map(
                (result) =>
                  '<details><summary>' +
                  escape(result.label) +
                  ' · ' +
                  (result.code === 0 ? 'PASS' : 'FAIL') +
                  '</summary><pre style="white-space:pre-wrap">' +
                  escape(result.output) +
                  '</pre></details>'
              )
              .join('')
          : '')
      : '';
    const estimate = mission?.estimate;
    byId('executivePlan').innerHTML = mission
      ? (estimate
          ? '<strong>' +
            escape(estimate.complexity) +
            ' · ' +
            escape(estimate.estimate) +
            '</strong>'
          : '') +
        mission.tasks
          .map(
            (task) =>
              '<p>' +
              escape(task.role) +
              ' · ' +
              escape(task.title) +
              ' · ' +
              escape(task.dependencies.join(', ') || 'Khởi đầu') +
              '</p>'
          )
          .join('') +
        escape(mission.clarification)
      : '';
    const evidence = mission?.evidence;
    byId('executiveEvidence').innerHTML = evidence
      ? '<strong>Chrome · ' +
        (evidence.ok ? 'Đã kiểm tra' : 'Bị chặn') +
        '</strong><p>' +
        escape(evidence.version) +
        ' ' +
        escape(evidence.error) +
        '</p>' +
        evidence.views
          .filter((view) => view.image)
          .map((view) => {
            const url = '/api/evidence/' + mission.id + '/' + view.image;
            return (
              '<a target="_blank" rel="noopener" href="' +
              url +
              '"><img src="' +
              url +
              '" alt="' +
              escape(view.name) +
              '"/><span>' +
              escape(view.name) +
              ' · ' +
              view.width +
              ' × ' +
              view.height +
              '</span></a>'
            );
          })
          .join('')
      : mission?.browserCheck
        ? 'Đã bật QA Chrome'
        : '';
    const history = byId('executiveHistory');
    history.innerHTML = (mission?.events || [])
      .filter((event) =>
        [
          'coo.replan',
          'ceo.ask',
          'coo.reply',
          'communication.decision',
          'ceo.pause',
          'mission.priority',
          'mission.stopped',
          'ceo.approve'
        ].includes(event.type)
      )
      .map(
        (event) =>
          '<p><strong>' +
          escape(
            {
              'ceo.ask': 'CEO',
              'coo.reply': 'COO',
              'coo.replan': 'COO · Điều chỉnh',
              'mission.stopped': 'Tạm ngưng',
              'mission.priority': 'Ưu tiên',
              'ceo.pause': 'CEO · Tạm dừng',
              'communication.decision': 'Quyết định',
              'ceo.approve': 'Nghiệm thu'
            }[event.type]
          ) +
          '</strong> · ' +
          escape(event.message) +
          '</p>'
      )
      .join('');
    history.scrollTop = history.scrollHeight;
  }
}
