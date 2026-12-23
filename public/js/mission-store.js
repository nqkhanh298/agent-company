export class MissionStore {
  constructor(storage = localStorage) {
    this.storage = storage;
    const savedSelection = storage.getItem('mission');
    this.selectedId = savedSelection || null;
    this.initialSelection = savedSelection == null;
    this.viewingCancelledId = null;
    this.selectedTaskId = null;
    this.selectedAgent = null;
    this.selectedEventId = null;
    this.projectFilter = '';
    this.departmentFilter = '';
    this.blockedOnly = false;
    this.channel = 'project';
    this.openPanel = null;
    this.missions = [];
    this.agents = [];
    this.roster = {};
    this.operations = { limit: 2, running: [], waiting: [] };
    this.templates = [];
    this.connected = false;
    this.lastUpdate = null;
    this.lastRenderedSnapshot = '';
  }

  select(id) {
    id ||= null;
    if (this.selectedId !== id) {
      this.selectedTaskId = null;
      this.selectedAgent = null;
      this.selectedEventId = null;
      this.channel = 'project';
    }
    this.selectedId = id;
    this.initialSelection = false;
    this.viewingCancelledId = this.selectedMission?.status === 'Cancelled' ? id : null;
    // Empty storage value preserves an intentional idle office across refreshes.
    this.storage.setItem('mission', this.viewingCancelledId ? '' : id || '');
    this.invalidate();
  }

  selectTask(taskId, role = null) {
    this.selectedTaskId = taskId;
    this.selectedAgent = role;
    this.selectedEventId = null;
    this.invalidate();
  }

  invalidate() {
    this.lastRenderedSnapshot = '';
  }

  update({
    missions,
    agents,
    roster = this.roster,
    operations = this.operations,
    templates = this.templates
  }) {
    const previous = new Map(this.missions.map((mission) => [mission.id, mission]));
    this.missions = missions.map((mission) => {
      const cached = previous.get(mission.id);
      return cached && cached.events.length > mission.events.length ? cached : mission;
    });
    this.agents = agents;
    this.roster = roster;
    this.operations = operations;
    this.templates = templates;
    const selected = this.visibleMissions.find((mission) => mission.id === this.selectedId);
    if (selected?.status === 'Cancelled' && this.viewingCancelledId !== selected.id) {
      this.select(null);
    } else if (this.initialSelection || (this.selectedId && !selected)) {
      this.select(this.defaultMissionId);
    }
    this.connected = true;
    this.lastUpdate = new Date();
  }

  get visibleMissions() {
    return this.missions.filter(
      (mission) => !this.projectFilter || mission.project === this.projectFilter
    );
  }

  get defaultMissionId() {
    return this.visibleMissions.find((mission) => mission.status !== 'Cancelled')?.id || null;
  }

  get selectedMission() {
    return this.missions.find((mission) => mission.id === this.selectedId);
  }

  get selectedTask() {
    return this.selectedMission?.tasks.find((task) => task.id === this.selectedTaskId);
  }

  hasChanged() {
    const snapshot = JSON.stringify([
      this.selectedId,
      this.selectedTaskId,
      this.selectedAgent,
      this.selectedEventId,
      this.projectFilter,
      this.departmentFilter,
      this.blockedOnly,
      this.channel,
      this.openPanel,
      this.connected,
      this.missions,
      this.agents,
      this.roster,
      this.operations,
      this.templates
    ]);
    if (snapshot === this.lastRenderedSnapshot) return false;
    this.lastRenderedSnapshot = snapshot;
    return true;
  }
}
