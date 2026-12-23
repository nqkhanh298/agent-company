import { appendEvent } from '../domain/mission.js';

export class MissionEvents {
  /** @param {import('./ports.js').MissionRepositoryPort} repository */
  constructor(repository) {
    this.repository = repository;
  }

  record(mission, type, message, details = {}) {
    const event = appendEvent(mission, type, message, details);
    // Persist the state and its event together in the existing SQLite record.
    this.repository.save(mission);
    return event;
  }
}
