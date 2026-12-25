export function sqliteSubmissions(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, data TEXT NOT NULL
  )`)
  const save = db.prepare(`INSERT INTO submissions (id, url, data) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data`)
  const insert = db.prepare('INSERT INTO submissions (id, url, data) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
  const list = db.prepare('SELECT data FROM submissions ORDER BY rowid DESC')
  const byURL = db.prepare('SELECT 1 FROM submissions WHERE url = ?')
  const byId = db.prepare('SELECT data FROM submissions WHERE id = ?')
  return {
    hasURL: (url) => Boolean(byURL.get(url)),
    get: (id) => JSON.parse(byId.get(id)?.data ?? 'null'),
    all: () => list.all().map(({ data }) => JSON.parse(data)),
    insert: (item) => insert.run(item.id, item.url, JSON.stringify(item)),
    put: (item) => save.run(item.id, item.url, JSON.stringify(item)),
  }
}
