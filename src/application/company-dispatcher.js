import { priorityValue } from '../domain/operations.js';

// One station per specialist role, with two execution slots shared by the company.
export class CompanyDispatcher {
  constructor(limit = 2) {
    this.limit = limit;
    this.pending = [];
    this.running = new Map();
  }

  run(mission, task, signal, execute) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new Error('Cancelled'));
      const entry = { mission, task, signal, execute, resolve, reject };
      entry.cancel = () => {
        this.pending = this.pending.filter((candidate) => candidate !== entry);
        reject(new Error('Cancelled'));
        this.pump();
      };
      signal.addEventListener('abort', entry.cancel, { once: true });
      this.pending.push(entry);
      this.pump();
    });
  }

  ordered() {
    return this.pending.slice().sort((a, b) => priorityValue(b.mission) - priorityValue(a.mission));
  }

  pump() {
    while (this.running.size < this.limit) {
      const entry = this.ordered().find(
        ({ task, signal }) => !signal.aborted && !this.running.has(task.role)
      );
      if (!entry) return;
      this.pending.splice(this.pending.indexOf(entry), 1);
      entry.signal.removeEventListener('abort', entry.cancel);
      this.running.set(entry.task.role, entry);
      void this.execute(entry);
    }
  }

  async execute(entry) {
    try {
      entry.resolve(await entry.execute());
    } catch (error) {
      entry.reject(error);
    } finally {
      this.running.delete(entry.task.role);
      this.pump();
    }
  }

  state() {
    const describe = ({ mission, task }) => ({
      missionId: mission.id,
      taskId: task.id,
      role: task.role,
      priority: mission.priority || 'normal'
    });
    return {
      limit: this.limit,
      running: [...this.running.values()].map(describe),
      waiting: this.ordered().map(describe)
    };
  }
}
