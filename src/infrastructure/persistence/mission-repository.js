import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export class MissionRepository {
  constructor(directory) {
    mkdirSync(directory, { recursive: true });
    this.database = new DatabaseSync(join(directory, 'company.sqlite'));
    this.database.exec(
      'CREATE TABLE IF NOT EXISTS missions(id TEXT PRIMARY KEY, body TEXT NOT NULL)'
    );

    this.listStatement = this.database.prepare('SELECT body FROM missions ORDER BY rowid DESC');
    this.getStatement = this.database.prepare('SELECT body FROM missions WHERE id=?');
    this.saveStatement = this.database.prepare(
      'INSERT INTO missions VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body'
    );
  }

  /** @returns {import('../../domain/mission.js').Mission[]} */
  list() {
    return this.listStatement.all().map((row) => JSON.parse(row.body));
  }

  /**
   * @param {string} id
   * @returns {import('../../domain/mission.js').Mission}
   */
  get(id) {
    const row = this.getStatement.get(id);
    if (!row) throw new Error('Mission not found');
    return JSON.parse(row.body);
  }

  /** @param {import('../../domain/mission.js').Mission} mission */
  save(mission) {
    this.saveStatement.run(mission.id, JSON.stringify(mission));
  }

  close() {
    this.database.close();
  }
}
