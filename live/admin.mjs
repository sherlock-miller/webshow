import { backup, DatabaseSync } from 'node:sqlite'
import { existsSync, readdirSync, mkdirSync, chmodSync, linkSync, unlinkSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { dataRoot, DB_FILE, openDB, atomic, checkClock, verifyDB, logEvent, DAY } from './db.mjs'
import { issueInvite, setAccess, token } from './auth.mjs'

function readVerified(path) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('PRAGMA trusted_schema=OFF')
    verifyDB(db)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

async function snapshot(db, dest, restore) {
  if (existsSync(dest)) throw new Error('目标文件已存在。')
  const temp = dest + '.' + token(8) + '.tmp'
  try {
    await backup(db, temp)
    chmodSync(temp, 0o600)
    const next = new DatabaseSync(temp)
    try {
      next.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE;')
      verifyDB(next)
      if (restore)
        atomic(next, () => {
          next.exec(`DELETE FROM sessions; DELETE FROM claims; UPDATE invites SET revoked=1;
          UPDATE works SET hook=NULL,hook_until=NULL,verified_until=NULL;
          DELETE FROM maintenance;`)
          logEvent(next, null, '从备份恢复', 'webshow')
        })
      verifyDB(next)
    } finally {
      next.close()
    }
    // Exclusive publish. Never overwrite a running database or a previous backup.
    linkSync(temp, dest)
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}

export async function runAdmin([command, arg, value], root = dataRoot()) {
  if (command === 'restore') {
    if (!arg || !value) throw new Error('用法：restore 备份文件 全新目录')
    const target = resolve(value)
    if (existsSync(target) && readdirSync(target).length) throw new Error('只能恢复到空目录。')
    const source = readVerified(resolve(arg))
    try {
      mkdirSync(target, { recursive: true, mode: 0o700 })
      await snapshot(source, join(target, DB_FILE), true)
      return { restored: target, sessionsRevoked: true }
    } finally {
      source.close()
    }
  }
  if (command === 'verify') {
    const db = readVerified(arg ? resolve(arg) : join(root, DB_FILE))
    try {
      return {
        integrity: 'ok',
        users: db.prepare('SELECT COUNT(*) n FROM users').get().n,
        works: db.prepare('SELECT COUNT(*) n FROM works').get().n,
      }
    } finally {
      db.close()
    }
  }
  const db = openDB(root, { init: command === 'init' })
  try {
    if (command !== 'status') checkClock(db)
    if (command === 'backup') {
      if (!arg) throw new Error('用法：backup 备份目录 [保留天数]')
      const keep = value === undefined ? null : Number(value)
      if (keep !== null && (!Number.isInteger(keep) || keep < 2 || keep > 365))
        throw new Error('保留天数应为 2–365。')
      const dir = resolve(arg)
      mkdirSync(dir, { mode: 0o700, recursive: true })
      const dest = join(dir, 'webshow-' + Date.now() + '-' + token(5) + '.sqlite')
      await snapshot(db, dest, false)
      db.prepare('INSERT OR REPLACE INTO maintenance(key,value) VALUES(?,?)').run('backup', Date.now())
      if (keep)
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const file = join(dir, entry.name)
          if (
            entry.isFile() &&
            /^webshow-\d{13}-[\w-]{7}\.sqlite$/.test(entry.name) &&
            statSync(file).mtimeMs < Date.now() - keep * DAY &&
            dirname(file) === dir
          )
            unlinkSync(file)
        }
      return { backup: dest, integrity: 'ok' }
    }
    return atomic(db, () => {
      if (command === 'init' || command === 'bootstrap') {
        if (db.prepare("SELECT id FROM users WHERE role='admin' AND state='active'").get()) {
          throw new Error('已有管理员，请使用普通邀请码。')
        }
        db.exec("UPDATE invites SET revoked=1 WHERE role='admin'")
        return { role: 'admin', ...issueInvite(db, null, 'admin') }
      }
      if (command === 'invite') return issueInvite(db, null)
      if (command === 'access' && arg && value) return setAccess(db, arg, value)
      if (command === 'status') {
        const now = Date.now()
        const expiringBefore = now - 75 * DAY
        const maintenance = db.prepare('SELECT * FROM maintenance').all()
        const pending = {
          works: db.prepare("SELECT COUNT(*) n FROM works WHERE status='pending' AND kind!='lab'").get().n,
          comments: db.prepare("SELECT COUNT(*) n FROM comments WHERE status='pending'").get().n,
          reports: db.prepare('SELECT COUNT(*) n FROM reports WHERE resolution IS NULL').get().n,
          claims: db
            .prepare(
              `SELECT COUNT(*) n FROM claims c JOIN works w ON c.work=w.id JOIN users u ON c.user=u.id
              WHERE c.proved IS NOT NULL AND c.expires>? AND w.status IN ('active','paused') AND u.state='active'`
            )
            .get(now).n,
        }
        const expiringSoon = db
          .prepare(
            "SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND reviewed IS NOT NULL AND reviewed<=?"
          )
          .get(expiringBefore).n
        const failingChecks = db
          .prepare("SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND failures>0")
          .get().n
        const changedWorks = db
          .prepare("SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND changed=1")
          .get().n
        const backupAt = maintenance.find((row) => row.key === 'backup')?.value ?? null
        const tickAt = maintenance.find((row) => row.key === 'tick')?.value ?? null
        const backupAgeHours =
          backupAt === null ? null : Math.max(0, Math.round(((now - backupAt) / 3600000) * 10) / 10)
        const tickAgeMinutes =
          tickAt === null ? null : Math.max(0, Math.round(((now - tickAt) / 60000) * 10) / 10)
        const alerts = []
        if (backupAgeHours === null || backupAgeHours > 36) alerts.push('BACKUP_STALE')
        if (pending.reports > 0) alerts.push('UNRESOLVED_REPORTS')
        if (expiringSoon > 0) alerts.push('WORKS_EXPIRING_SOON')
        if (failingChecks > 0) alerts.push('CHECKS_FAILING')
        return {
          time: now,
          integrity: 'ok',
          users: db.prepare('SELECT role,state,COUNT(*) count FROM users GROUP BY role,state').all(),
          works: db.prepare('SELECT status,COUNT(*) count FROM works GROUP BY status').all(),
          maintenance,
          health: {
            pending,
            expiringSoon,
            failingChecks,
            changedWorks,
            backupAgeHours,
            tickAgeMinutes,
            alerts,
          },
        }
      }
      throw new Error(
        '命令：init | bootstrap | invite | access 用户名 reviewer|member|admin|disable|enable|signout | status | backup | verify | restore'
      )
    })
  } finally {
    db.close()
  }
}

if (import.meta.main) {
  process.umask(0o077)
  try {
    console.log(JSON.stringify(await runAdmin(process.argv.slice(2))))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
