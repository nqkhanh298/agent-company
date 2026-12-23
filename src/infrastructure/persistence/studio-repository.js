export class StudioRepository {
  constructor(database) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS studio_records(
        kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
        PRIMARY KEY(kind, id)
      )
    `);
    this.read = database.prepare('SELECT body FROM studio_records WHERE kind=? ORDER BY rowid');
    this.write = database.prepare(
      'INSERT INTO studio_records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body'
    );
    this.remove = database.prepare('DELETE FROM studio_records WHERE kind=? AND id=?');
  }

  list(kind) {
    return this.read.all(kind).map(({ body }) => JSON.parse(body));
  }

  save(kind, record) {
    this.write.run(kind, record.id, JSON.stringify(record));
  }

  delete(kind, id) {
    this.remove.run(kind, id);
  }
}
