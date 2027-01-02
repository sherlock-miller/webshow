import { mkdirSync, statSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { reviewedSubmissions, catalog } from '../catalog.mjs'

export const DAY = 86_400_000
export const DB_FILE = 'webshow.sqlite'
export const SCHEMA = 1
export const dataRoot = () => resolve(process.env.WEBSHOW_LIVE_DIR || '.webshow-live')

export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

export function atomic(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = fn()
    if (value instanceof Promise) throw new Error('Use synchronous transactions only')
    db.exec('COMMIT')
    return value
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

export function logEvent(db, actor, action, target, detail = '') {
  db.prepare('INSERT INTO events(at,actor,action,target,detail) VALUES(?,?,?,?,?)').run(
    Date.now(),
    actor ?? null,
    action,
    target,
    detail
  )
}

export function notify(db, user, message, work = null) {
  if (user)
    db.prepare('INSERT INTO notices(at,user,message,work) VALUES(?,?,?,?)').run(Date.now(), user, message, work)
}

export function verifyDB(db) {
  if (
    db.prepare('PRAGMA user_version').get().user_version !== SCHEMA ||
    db.prepare('PRAGMA application_id').get().application_id !== 1465075799
  ) {
    throw new Error('数据库版本或类型错误，请先核对备份与程序版本。')
  }
  if (
    db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw new Error('数据库完整性检查失败。')
}

// A disconnected machine can come back with a reset clock. Stop serving data until
// it catches up rather than extending an old session or a long-expired review.
export function checkClock(db, now = Date.now()) {
  const row = db
    .prepare("SELECT max(value) AS latest FROM maintenance WHERE key IN ('tick','cleanup','backup')")
    .get()
  if (row.latest > now + 120000) fail(503, '服务器时间回退，请由管理员校时。')
}

// The live service never opens the demo database, nor initializes missing data on restart.
export function openDB(dir = dataRoot(), { init = false, readOnly = false } = {}) {
  const path = join(dir, DB_FILE)
  if (init) {
    if (existsSync(path)) throw new Error('目录内已有数据库，拒绝覆盖。')
    mkdirSync(dir, { mode: 0o700, recursive: true })
  } else if (!existsSync(path) || !statSync(path).size) {
    throw new Error('没有找到正式库。首次运行请执行 node live/admin.mjs init。')
  }
  const db = new DatabaseSync(path, { readOnly, timeout: 5000 })
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;')
    if (!readOnly) db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
    if (init)
      atomic(db, () => {
        db.exec(schema)
        seed(db)
      })
    verifyDB(db)
    // Additive tables keep v1 snapshots and executable rollback compatible.
    if (!readOnly) atomic(db, () => db.exec(socialSchema))
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

function seed(db) {
  const insert = db.prepare(`INSERT INTO works
    (id,url,data,kind,status,updated,reviewed,next_check) VALUES(?,?,?,?,?,?,?,?)`)
  const now = Date.now()
  for (const { id, name, type, language, device, description, task } of catalog) {
    const data = { name, type, language, device, description, task, author: 'Webshow', login: '无需登录', expected: '' }
    insert.run(id, '/lab/' + id, JSON.stringify(data), 'lab', 'active', now, now, null)
  }
  for (const { id, url, reviewedAt, reviewNote, role, ...data } of reviewedSubmissions) {
    const reviewed = Date.parse(reviewedAt)
    insert.run(id, url, JSON.stringify(data), role, 'active', reviewed, reviewed, now)
    db.prepare('INSERT INTO history(work,rev,at,action,note) VALUES(?,?,?,?,?)').run(
      id,
      1,
      reviewed,
      '审核通过',
      reviewNote
    )
  }
  logEvent(db, null, '初始化', 'webshow')
}

const socialSchema = `
CREATE TABLE IF NOT EXISTS follows (
  follower INTEGER NOT NULL REFERENCES users, target INTEGER NOT NULL REFERENCES users,
  at INTEGER NOT NULL, notice INTEGER UNIQUE REFERENCES notices ON DELETE SET NULL,
  PRIMARY KEY(follower,target), CHECK(follower<>target)
) STRICT;
CREATE INDEX IF NOT EXISTS follows_target ON follows(target,follower);
CREATE TABLE IF NOT EXISTS github_profiles (
  user INTEGER PRIMARY KEY REFERENCES users, github_id INTEGER UNIQUE NOT NULL,
  login TEXT NOT NULL COLLATE NOCASE UNIQUE
) STRICT;
CREATE TRIGGER IF NOT EXISTS clear_follow_notice AFTER DELETE ON follows BEGIN
  DELETE FROM notices WHERE id=OLD.notice;
END;
CREATE TRIGGER IF NOT EXISTS hide_follow_notice AFTER UPDATE OF state ON users WHEN NEW.state='disabled' BEGIN
  DELETE FROM notices WHERE id IN (SELECT notice FROM follows WHERE follower=NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS clear_social AFTER UPDATE OF state ON users WHEN NEW.state='deleted' BEGIN
  DELETE FROM follows WHERE follower=NEW.id OR target=NEW.id;
  DELETE FROM github_profiles WHERE user=NEW.id;
END;
CREATE TABLE IF NOT EXISTS nominations (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  pitch TEXT NOT NULL,
  campus_hint TEXT NOT NULL DEFAULT '',
  submitted_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','promoted','dismissed')),
  handled_by INTEGER REFERENCES users,
  handled_at INTEGER
) STRICT;
CREATE INDEX IF NOT EXISTS nominations_status ON nominations(status, id);
CREATE TABLE IF NOT EXISTS creator_profiles (
  user INTEGER PRIMARY KEY REFERENCES users,
  bio TEXT NOT NULL DEFAULT '',
  pending_bio TEXT,
  bio_updated INTEGER NOT NULL DEFAULT 0,
  campus TEXT NOT NULL DEFAULT '',
  featured_work TEXT REFERENCES works ON DELETE SET NULL,
  invite_quota INTEGER NOT NULL DEFAULT 0,
  quota_granted INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TRIGGER IF NOT EXISTS clear_creator_profile AFTER UPDATE OF state ON users WHEN NEW.state='deleted' BEGIN
  DELETE FROM creator_profiles WHERE user=NEW.id;
END;
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES users,
  kind TEXT NOT NULL CHECK(kind IN ('circle','neighbours')),
  title TEXT NOT NULL,
  intro TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK(visibility IN ('private','pending_public','public')),
  updated INTEGER NOT NULL,
  reviewed INTEGER
) STRICT;
CREATE INDEX IF NOT EXISTS collections_owner ON collections(owner, kind);
CREATE INDEX IF NOT EXISTS collections_public ON collections(visibility, reviewed);
CREATE TABLE IF NOT EXISTS collection_items (
  collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE,
  pos INTEGER NOT NULL CHECK(pos >= 0 AND pos < 24),
  target_url TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(collection, pos),
  UNIQUE(collection, target_url)
) STRICT;
CREATE TRIGGER IF NOT EXISTS clear_collections AFTER UPDATE OF state ON users WHEN NEW.state='deleted' BEGIN
  DELETE FROM collections WHERE owner=NEW.id;
END;
`

const schema = `
PRAGMA application_id=1465075799;
PRAGMA user_version=${SCHEMA};
CREATE TABLE users (
  id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password TEXT NOT NULL, recovery TEXT, created INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('member','reviewer','admin')),
  state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','disabled','deleted'))
) STRICT;
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL,
  created INTEGER NOT NULL, seen INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions(user);
CREATE TABLE invites (
  hash TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('member','admin')), issued_by INTEGER REFERENCES users,
  used_by INTEGER REFERENCES users, revoked INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE works (
  id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, data TEXT NOT NULL CHECK(json_valid(data)),
  owner INTEGER REFERENCES users, kind TEXT NOT NULL CHECK(kind IN ('reader','author','lab')),
  status TEXT NOT NULL CHECK(status IN ('pending','active','withdrawn','changes','paused')),
  rev INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL, reviewed INTEGER, reason TEXT NOT NULL DEFAULT '',
  checked INTEGER, next_check INTEGER, failures INTEGER NOT NULL DEFAULT 0, result TEXT, digest TEXT,
  assertion TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL DEFAULT 0,
  verified_until INTEGER, hook TEXT, hook_until INTEGER
) STRICT;
CREATE INDEX work_owner ON works(owner);
CREATE INDEX work_check ON works(status,next_check);
CREATE TABLE history (
  id INTEGER PRIMARY KEY, work TEXT NOT NULL REFERENCES works, rev INTEGER NOT NULL,
  at INTEGER NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL, release TEXT,
  UNIQUE(work,release)
) STRICT;
CREATE TABLE claims (
  work TEXT NOT NULL REFERENCES works, user INTEGER NOT NULL REFERENCES users, token TEXT NOT NULL,
  expires INTEGER NOT NULL, proved INTEGER, PRIMARY KEY(work,user)
) STRICT;
CREATE TABLE notices (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users,
  message TEXT NOT NULL, work TEXT REFERENCES works, seen INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX notices_user ON notices(user,id);
CREATE TABLE reactions (
  user INTEGER NOT NULL REFERENCES users, work TEXT NOT NULL REFERENCES works,
  kind TEXT NOT NULL CHECK(kind IN ('like','save')), at INTEGER NOT NULL,
  PRIMARY KEY(user, work, kind)
) STRICT;
CREATE INDEX reactions_work ON reactions(work,kind);
CREATE TABLE comments (
  id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, work TEXT NOT NULL REFERENCES works,
  parent INTEGER REFERENCES comments, body TEXT NOT NULL, at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','active','hidden','deleted')), reason TEXT
) STRICT;
CREATE INDEX comments_work ON comments(work,status,id);
CREATE INDEX comments_status ON comments(status,id);
CREATE TABLE reports (
  id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, work TEXT NOT NULL REFERENCES works,
  comment INTEGER REFERENCES comments, at INTEGER NOT NULL, note TEXT NOT NULL, resolution TEXT
) STRICT;
CREATE INDEX reports_open ON reports(resolution,id);
CREATE TABLE events (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor INTEGER REFERENCES users,
  action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL
) STRICT;
CREATE TABLE visits (
  work TEXT NOT NULL REFERENCES works, day INTEGER NOT NULL, opens INTEGER NOT NULL,
  PRIMARY KEY(work, day)
) STRICT;
CREATE TABLE maintenance (key TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT;
`

export function cleanup(db, now = Date.now()) {
  atomic(db, () => {
    db.prepare('DELETE FROM sessions WHERE expires<=? OR seen<=?').run(now, now - DAY)
    db.prepare('DELETE FROM claims WHERE expires<=?').run(now)
    db.prepare('DELETE FROM invites WHERE expires<?').run(now - 30 * DAY)
    db.prepare('DELETE FROM events WHERE at<?').run(now - 180 * DAY)
    db.prepare('DELETE FROM notices WHERE at<?').run(now - 90 * DAY)
    db.prepare('DELETE FROM visits WHERE day<?').run(Math.floor(now / DAY) - 90)
    db.prepare('DELETE FROM reports WHERE resolution IS NOT NULL AND at<?').run(now - 180 * DAY)
    db.prepare("DELETE FROM nominations WHERE status!='pending' AND handled_at<?").run(now - 180 * DAY)
    db.prepare('UPDATE works SET hook=NULL,hook_until=NULL WHERE hook_until<=?').run(now)
    db.prepare('INSERT OR REPLACE INTO maintenance(key,value) VALUES(?,?)').run('cleanup', now)
  })
}
