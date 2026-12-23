export class OrganizationRepository {
  constructor(database) {
    this.database = database;
    database.exec(
      'CREATE TABLE IF NOT EXISTS organization(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)'
    );
    this.read = database.prepare('SELECT body FROM organization WHERE id=1');
    this.write = database.prepare(
      'INSERT INTO organization VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body'
    );
  }

  get() {
    const row = this.read.get();
    return row ? JSON.parse(row.body) : null;
  }

  save(state) {
    this.write.run(JSON.stringify(state));
  }

  transaction(operation) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.database.exec('COMMIT');
      return result;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }
}
