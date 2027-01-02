import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { atomic, DAY, fail, logEvent } from './db.mjs'

const derive = promisify(scrypt)
export const digest = (value) => createHash('sha256').update(value).digest('base64url')
export const token = (size = 32) => randomBytes(size).toString('base64url')
const maxLife = 7 * DAY
const invalid = '账号或密码不正确，或账号不可用。'
const noInvite = '邀请码无效、已使用或已过期。'

export function requireUser(user) {
  if (!user) fail(401, '请先登录。')
  return user
}

export function reviewer(user) {
  requireUser(user)
  if (!['admin', 'reviewer'].includes(user.role)) fail(403, '需要审核权限。')
}
export function admin(user) {
  requireUser(user)
  if (user.role !== 'admin') fail(403, '需要管理员权限。')
}

export function input(value, label, max) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value) ||
    !value.isWellFormed()
  )
    fail(400, '请填写有效的' + label + '，最多 ' + max + ' 个字符。')
  return value.trim()
}

export function username(value) {
  const name = input(value, '用户名', 24).normalize('NFKC')
  if (!/^[a-zA-Z0-9\p{Script=Han}][a-zA-Z0-9_\-\p{Script=Han}]{1,23}$/u.test(name)) {
    fail(400, '用户名限 2–24 个汉字、英文字母、数字、下划线或短横线，首位为字母、汉字或数字。')
  }
  return name
}

let hashing = 0
async function hashPassword(password, salt = token(16)) {
  if (
    typeof password !== 'string' ||
    !password.isWellFormed() ||
    password.length > 256 ||
    Array.from(password.trim()).length < 15
  )
    fail(400, '请使用至少 15 个字符、最多 256 个字符的独立密码。')
  if (hashing >= 2) fail(429, '登录服务繁忙，请稍后重试。')
  hashing++
  try {
    const key = await derive(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 })
    return 'scrypt1.' + salt + '.' + key.toString('base64url')
  } finally {
    hashing--
  }
}

async function checkPassword(password, stored) {
  const candidate = await hashPassword(password, stored?.split('.')[1])
  const a = Buffer.from(candidate)
  const b = Buffer.from(stored || '')
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail(401, invalid)
}

export function issueInvite(db, issuer, role = 'member') {
  if (issuer) {
    admin(issuer)
    if (role !== 'member') fail(403, '仅能从服务器授权管理权限。')
  }
  const code = token(24)
  const id = token(9)
  const expires = Date.now() + (role === 'admin' ? 30 * 60000 : 7 * DAY)
  db.prepare('INSERT INTO invites(hash,id,expires,role,issued_by) VALUES(?,?,?,?,?)').run(
    digest(code),
    id,
    expires,
    role,
    issuer?.id ?? null
  )
  logEvent(db, issuer?.id, '创建邀请码', id, role)
  return { code, expires, id }
}

export function issueMemberInvite(db, issuer) {
  requireUser(issuer)
  const run = () => {
    const updated = db
      .prepare('UPDATE creator_profiles SET invite_quota=invite_quota-1 WHERE user=? AND invite_quota>0')
      .run(issuer.id)
    if (!updated.changes) fail(403, '当前没有可用的同行邀请配额。')
    const remaining = db
      .prepare('SELECT invite_quota FROM creator_profiles WHERE user=?')
      .get(issuer.id).invite_quota
    const code = token(24)
    const id = token(9)
    const expires = Date.now() + 7 * DAY
    db.prepare("INSERT INTO invites(hash,id,expires,role,issued_by) VALUES(?,?,?,'member',?)").run(
      digest(code),
      id,
      expires,
      issuer.id
    )
    logEvent(db, issuer.id, '创作者签发邀请码', id, 'member')
    return { code, id, expires, remaining }
  }
  return db.isTransaction ? run() : atomic(db, run)
}

export function setAccess(db, name, action, actor = null) {
  if (actor) admin(actor)
  const target = db.prepare("SELECT id,name,role,state FROM users WHERE name=? AND state!='deleted'").get(name)
  if (!target) fail(404, '账号不存在。')
  if (target.role === 'admin' && actor) fail(403, '请通过服务器管理管理员。')
  if (
    target.role === 'admin' &&
    target.state === 'active' &&
    ['disable', 'member', 'reviewer'].includes(action) &&
    db.prepare("SELECT count(*) AS n FROM users WHERE role='admin' AND state='active'").get().n < 2
  ) {
    fail(409, '需要保留至少一名可登录的管理员。')
  }
  if (['reviewer', 'member'].includes(action) || (action === 'admin' && !actor)) {
    db.prepare('UPDATE users SET role=? WHERE id=?').run(action, target.id)
  } else if (action === 'enable' || action === 'disable') {
    db.prepare('UPDATE users SET state=? WHERE id=?').run(
      action === 'enable' ? 'active' : 'disabled',
      target.id
    )
  } else if (action !== 'signout') fail(400, '不支持此操作。')
  revoke(db, target.id)
  logEvent(db, actor?.id, '账号权限', String(target.id), action)
  return { ok: true }
}

function revoke(db, user) {
  db.prepare('DELETE FROM sessions WHERE user=?').run(user)
  db.prepare('UPDATE works SET hook=NULL,hook_until=NULL WHERE owner=?').run(user)
  db.prepare('UPDATE invites SET revoked=1 WHERE issued_by=? AND used_by IS NULL').run(user)
}

const viewUser = (row) => ({ id: row.id, name: row.name, role: row.role })
export function identity(db, secret) {
  if (!secret || secret.length !== 43) return null
  const now = Date.now()
  const row = db
    .prepare(
      `SELECT u.id,u.name,u.role,s.seen FROM users u JOIN sessions s ON s.user=u.id
    WHERE s.hash=? AND u.state='active' AND s.expires>? AND s.seen>?`
    )
    .get(digest(secret), now, now - DAY)
  if (!row) return null
  if (row.seen < now - 15 * 60000)
    db.prepare('UPDATE sessions SET seen=? WHERE hash=?').run(now, digest(secret))
  return { ...viewUser(row), csrf: digest('csrf-' + secret) }
}

export function sessionCookie(secure, secret) {
  const name = secure ? '__Host-webshow' : 'webshow_local'
  return `${name}=${secret || ''}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${secret ? maxLife / 1000 : 0}${secure ? '; Secure' : ''}`
}

export function sessionSecret(secure, req) {
  const key = (secure ? '__Host-webshow' : 'webshow_local') + '='
  return req.headers.cookie
    ?.split(';')
    .map((v) => v.trim())
    .find((part) => part.startsWith(key))
    ?.slice(key.length)
}

export function signIn(db, row, recovery) {
  const secret = token()
  const now = Date.now()
  db.prepare('INSERT INTO sessions(hash,user,expires,created,seen) VALUES(?,?,?,?,?)').run(
    digest(secret),
    row.id,
    now + maxLife,
    now,
    now
  )
  db.prepare(
    `DELETE FROM sessions WHERE user=? AND hash NOT IN
    (SELECT hash FROM sessions WHERE user=? ORDER BY created DESC,rowid DESC LIMIT 5)`
  ).run(row.id, row.id)
  return { secret, data: { user: viewUser(row), recovery } }
}

export async function authenticate(db, action, body, session) {
  if (action === 'logout') {
    if (session) db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(session))
    return { secret: '', data: { ok: true } }
  }
  if (action === 'register') {
    const name = username(body.name)
    if (body.accept !== true) fail(400, '请阅读并同意使用规则与隐私说明。')
    const hash = digest(input(body.code, '邀请码', 80))
    const invite = () =>
      db
        .prepare(
          `SELECT role,id FROM invites WHERE hash=? AND used_by IS NULL
      AND revoked=0 AND expires>?`
        )
        .get(hash, Date.now()) || fail(400, noInvite)
    invite()
    const password = await hashPassword(body.password)
    const recovery = token(24)
    return atomic(db, () => {
      const { role, id } = invite()
      const created = db
        .prepare(
          `INSERT OR IGNORE INTO users(name,password,recovery,created,role)
        VALUES(?,?,?,?,?)`
        )
        .run(name, password, digest(recovery), Date.now(), role)
      if (!created.changes) fail(409, '该用户名已被使用。')
      const user = { id: created.lastInsertRowid, name, role }
      db.prepare('UPDATE invites SET used_by=? WHERE hash=?').run(user.id, hash)
      logEvent(db, user.id, '注册', id, role)
      return signIn(db, user, recovery)
    })
  }
  const current = identity(db, session)
  const isAccount = ['password', 'delete'].includes(action)
  const name = isAccount ? requireUser(current).name : username(body.name)
  const lookup = () => db.prepare("SELECT * FROM users WHERE name=? AND state='active'").get(name)
  const row = lookup()
  if (action === 'recover') {
    if (digest(input(body.code, '恢复码', 80)) !== row?.recovery) fail(401, '账号或恢复码无效。')
  } else {
    await checkPassword(body.password, row?.password)
  }
  const replacement = ['recover', 'password'].includes(action) ? await hashPassword(body.newPassword) : null
  return atomic(db, () => {
    const latest = lookup()
    if (
      !latest ||
      latest.password !== row.password ||
      latest.role !== row.role ||
      (isAccount && identity(db, session)?.id !== row.id)
    )
      fail(401, invalid)
    if (action === 'login') return signIn(db, latest)
    if (action === 'delete') {
      if (row.role !== 'member') fail(403, '请先解除审核或管理权限再注销。')
      revoke(db, row.id)
      for (const table of ['claims', 'reactions', 'notices'])
        db.prepare('DELETE FROM ' + table + ' WHERE user=?').run(row.id)
      db.prepare("UPDATE comments SET status='deleted',body='',reason=NULL WHERE user=?").run(row.id)
      db.prepare(
        `UPDATE works SET owner=NULL,verified_until=NULL,status='withdrawn',rev=rev+1,updated=?
        WHERE owner=?`
      ).run(Date.now(), row.id)
      db.prepare("UPDATE users SET state='deleted',password='',recovery=NULL,name=? WHERE id=?").run(
        '~removed-' + row.id,
        row.id
      )
      logEvent(db, row.id, '注销账号', String(row.id))
      return { secret: '', data: { ok: true } }
    }
    if (!replacement) fail(404, '操作不存在。')
    const recovery = token(24)
    revoke(db, row.id)
    db.prepare('UPDATE users SET password=?,recovery=? WHERE id=?').run(replacement, digest(recovery), row.id)
    logEvent(db, row.id, '更新密码', String(row.id))
    return signIn(db, latest, recovery)
  })
}
