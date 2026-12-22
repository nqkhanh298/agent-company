export class MissionStore {
  constructor(storage = localStorage) {
    this.storage = storage;
    this.selectedId = storage.getItem('mission');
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
    this.connected = false;
    this.lastUpdate = null;
    this.lastRenderedSnapshot = '';
  }

  select(id) {
    if (this.selectedId !== id) {
      this.selectedTaskId = null;
      this.selectedAgent = null;
      this.selectedEventId = null;
      this.channel = 'project';
    }
    this.selectedId = id;
    if (id) this.storage.setItem('mission', id);
    else this.storage.removeItem?.('mission');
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

  update({ missions, agents }) {
    const previous = new Map(this.missions.map((mission) => [mission.id, mission]));
    this.missions = missions.map((mission) => {
      const cached = previous.get(mission.id);
      return cached && cached.events.length > mission.events.length ? cached : mission;
    });
    this.agents = agents;
    if (!this.visibleMissions.some((mission) => mission.id === this.selectedId)) {
      const nextId = this.visibleMissions[0]?.id;
      if (this.selectedId !== nextId) this.select(nextId);
    }
    this.connected = true;
    this.lastUpdate = new Date();
  }

  get visibleMissions() {
    return this.missions.filter(
      (mission) => !this.projectFilter || mission.project === this.projectFilter
    );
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
      this.agents
    ]);
    if (snapshot === this.lastRenderedSnapshot) return false;
    this.lastRenderedSnapshot = snapshot;
    return true;
  }
}
