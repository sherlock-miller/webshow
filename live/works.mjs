import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { submissionChoices } from '../public/choices.js'
import { catalog, reviewedSubmissions } from '../catalog.mjs'
import { atomic, DAY, fail, logEvent, notify } from './db.mjs'
import { digest, input, reviewer, token } from './auth.mjs'
import { externalURL } from './probe.mjs'
import { REVIEW_LIFE, RENEW_WINDOW, RENEW_REQUEST_WINDOW } from './checks.mjs'
import { mergeDirectory } from './directory.mjs'

export const WORK_COVER_FILE_PATTERN = /^[a-z0-9-]{8,48}-r\d+\.webp$/
export const WORK_COVER_KINDS = new Set(['og', 'logo', 'shot'])
const COVER_BG_PATTERN = /^#[0-9a-f]{6}$/i
const COVER_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function normalizeCover(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (!WORK_COVER_KINDS.has(raw.kind)) return null
  if (typeof raw.file !== 'string' || !WORK_COVER_FILE_PATTERN.test(raw.file)) return null
  if (raw.bg !== undefined && (typeof raw.bg !== 'string' || !COVER_BG_PATTERN.test(raw.bg))) return null
  if (raw.captured !== undefined && (typeof raw.captured !== 'string' || !COVER_DATE_PATTERN.test(raw.captured))) {
    return null
  }
  return {
    kind: raw.kind,
    file: raw.file,
    bg: raw.bg ? raw.bg.toLowerCase() : '#f5f2ea',
    captured: raw.captured || '',
  }
}

// Older databases did not store language. Only the original seed entries
// have a known fallback. Never infer a submitted site's language from its pitch.
const seedLanguages = new Map([...catalog,...reviewedSubmissions].map(s=>[s.id,s.language]))
function workData(row) {
  const data = JSON.parse(row.data)
  data.language ??= seedLanguages.get(row.id) ?? '未标注'
  return data
}

function choice(value, choices) {
  if (!choices.includes(value)) fail(400, '请选择有效的投稿选项。')
  return value
}
function details(body) {
  if (body.consent !== true) fail(400, '请确认这些投稿资料可公开分享。')
  return JSON.stringify({
    name: input(body.name, '作品名称', 60),
    author: input(body.author, '署名', 40),
    type: choice(body.type, submissionChoices.type),
    language: choice(body.language ?? '未标注', submissionChoices.language),
    device: choice(body.device, submissionChoices.device),
    login: choice(body.login, submissionChoices.login),
    task: input(body.task, '核心操作', 160),
    description: input(body.description, '推荐理由', 240),
    expected: input(body.expected, '预期结果', 160),
  })
}

function record(db, id, actor, action, note = '', release = null) {
  const work = db.prepare('SELECT owner,rev,data FROM works WHERE id=?').get(id)
  db.prepare('INSERT INTO history(at,work,action,note,rev,release) VALUES(?,?,?,?,?,?)').run(
    Date.now(),
    id,
    action,
    note,
    work.rev,
    release
  )
  logEvent(db, actor, action, id)
  if (actor !== work.owner)
    notify(db, work.owner, '《' + JSON.parse(work.data).name + '》' + action + '。' + note, id)
  return { id, revision: work.rev }
}

export function submit(db, user, body, origin) {
  const url = externalURL(input(body.url, '公开页面地址', 2048))
  if (!url || url.hostname === new URL(origin).hostname)
    fail(400, '请使用公开的外站 HTTPS 链接，去掉临时授权参数。')
  if (db.prepare('SELECT id FROM works WHERE url=?').get(url.href)) {
    fail(409, '此页面已有记录。已收录作品可在作品页申请认领，其他情况请联系运营者。')
  }
  const count = db
    .prepare("SELECT count(*) AS n FROM works WHERE owner=? AND status='pending'")
    .get(user.id)
  if (count.n >= 10) fail(429, '已有 10 条投稿待审核，请等审核结束后再提交。')
  const id = randomUUID()
  db.prepare(`INSERT INTO works(id,url,owner,kind,data,status,updated) VALUES(?,?,?,?,?,'pending',?)`).run(
    id,
    url.href,
    user.id,
    choice(body.role, ['reader', 'author']),
    details(body),
    Date.now()
  )
  return record(db, id, user.id, '提交审核')
}

export function nominate(db, body, origin) {
  const url = externalURL(input(body.url, '公开页面地址', 2048))
  if (!url || url.hostname === new URL(origin).hostname)
    fail(400, '请使用公开的外站 HTTPS 链接，去掉临时授权参数。')
  const pitch = input(body.pitch, '推荐看点', 200)
  const title =
    body.title === undefined || body.title === null || String(body.title).trim() === ''
      ? ''
      : input(body.title, '站名', 60)
  const campusHint =
    body.campusHint === undefined || body.campusHint === null || String(body.campusHint).trim() === ''
      ? ''
      : input(body.campusHint, '学校线索', 40)
  if (db.prepare('SELECT id FROM works WHERE url=?').get(url.href)) {
    fail(409, '此页面已有记录。')
  }
  if (db.prepare('SELECT id FROM nominations WHERE url=?').get(url.href)) {
    fail(409, '此线索已收到，感谢分享。')
  }
  if (db.prepare("SELECT count(*) AS n FROM nominations WHERE status='pending'").get().n >= 500) {
    fail(503, '线索池暂满，请稍后再试。')
  }
  db.prepare(
    'INSERT INTO nominations(url,title,pitch,campus_hint,submitted_at) VALUES(?,?,?,?,?)'
  ).run(url.href, title, pitch, campusHint, Date.now())
  return { ok: true }
}

export function handleNomination(db, user, rawId, body) {
  reviewer(user)
  if (!Number.isSafeInteger(rawId) || rawId < 1) fail(400, '无效编号。')
  const row = db.prepare("SELECT * FROM nominations WHERE id=? AND status='pending'").get(rawId)
  if (!row) fail(409, '该线索已处理或不存在。')
  const now = Date.now()
  if (body.action === 'dismiss') {
    db.prepare("UPDATE nominations SET status='dismissed',handled_by=?,handled_at=? WHERE id=?").run(
      user.id,
      now,
      rawId
    )
    logEvent(db, user.id, '忽略线索', String(rawId))
    return { ok: true }
  }
  if (body.action === 'promote') {
    if (db.prepare('SELECT id FROM works WHERE url=?').get(row.url)) {
      fail(409, '此页面已有记录。')
    }
    const workId = randomUUID()
    db.prepare(
      "INSERT INTO works(id,url,owner,kind,data,status,updated) VALUES(?,?,?,'reader',?,'pending',?)"
    ).run(workId, row.url, user.id, details(body), now)
    db.prepare("UPDATE nominations SET status='promoted',handled_by=?,handled_at=? WHERE id=?").run(
      user.id,
      now,
      rawId
    )
    record(db, workId, user.id, '采纳线索送审')
    return { ok: true, id: workId }
  }
  fail(400, '不支持的线索处理方式。')
}

export function publicWork(db, id) {
  return (
    db
      .prepare(
        `SELECT * FROM works WHERE id=? AND status='active' AND
    (kind='lab' OR reviewed>?)`
      )
      .get(id, Date.now() - REVIEW_LIFE) || fail(404, '作品暂不可用。')
  )
}

export function grantCreatorQuota(db, userId) {
  if (!userId) return false
  db.prepare('INSERT OR IGNORE INTO creator_profiles(user) VALUES(?)').run(userId)
  const updated = db
    .prepare(
      'UPDATE creator_profiles SET invite_quota=invite_quota+3, quota_granted=1 WHERE user=? AND quota_granted=0'
    )
    .run(userId)
  if (updated.changes > 0) {
    logEvent(db, null, '授予同行邀请配额', String(userId), '3')
    notify(db, userId, '恭喜作品过审，你已获得 3 枚同行邀请码配额，可在「朋友/个人资料」中签发。')
    return true
  }
  return false
}

export function syncCreatorQuota(db, userId) {
  if (!userId) return false
  const profile = db.prepare('SELECT quota_granted FROM creator_profiles WHERE user=?').get(userId)
  if (profile?.quota_granted) return false
  const now = Date.now()
  const eligible = db
    .prepare(
      `SELECT 1 FROM works WHERE owner=? AND (
        (kind='author' AND status='active') OR verified_until>?
      ) LIMIT 1`
    )
    .get(userId, now)
  if (!eligible) return false
  return db.isTransaction ? grantCreatorQuota(db, userId) : atomic(db, () => grantCreatorQuota(db, userId))
}

export function creatorWorks(db, userId, origin) {
  const now = Date.now()
  return db
    .prepare(
      `SELECT w.id,url,data,kind,rev,reviewed,verified_until,
    (SELECT count(*) FROM reactions WHERE work=w.id AND kind='like') AS likes,
    (SELECT count(*) FROM comments WHERE work=w.id AND status='active') AS replies
    FROM works w
    WHERE w.owner=? AND w.status='active' AND w.kind='author' AND w.reviewed>?
    ORDER BY w.reviewed DESC,w.rowid`
    )
    .all(userId, now - REVIEW_LIFE)
    .map((row) => {
      const data = workData(row)
      const cover = normalizeCover(data.cover)
      return {
        id: row.id,
        ...data,
        cover: cover
          ? {
              kind: cover.kind,
              url: '/media/covers/works/' + cover.file,
              bg: cover.bg,
              captured: cover.captured,
            }
          : null,
        external: true,
        url: new URL(row.url, origin).href,
        version: row.rev,
        reviewed: row.reviewed,
        verified: row.verified_until > now,
        likes: row.likes,
        replies: row.replies,
      }
    })
}

export function feed(db, origin) {
  return db
    .prepare(
      `SELECT w.id,url,data,kind,rev,reviewed,verified_until,
    u.id AS creatorId,u.name AS creatorName,g.login AS github,
    (SELECT count(*) FROM reactions WHERE work=w.id AND kind='like') AS likes,
    (SELECT count(*) FROM comments WHERE work=w.id AND status='active') AS replies
    FROM works w LEFT JOIN users u ON w.kind='author' AND w.owner=u.id AND u.state='active'
    LEFT JOIN github_profiles g ON g.user=u.id
    WHERE status='active' AND (kind='lab' OR reviewed>?)
    ORDER BY (kind='lab'),reviewed DESC,w.rowid`
    )
    .all(Date.now() - REVIEW_LIFE)
    .map((row) => {
      const data = workData(row)
      const cover = row.kind !== 'lab' ? normalizeCover(data.cover) : null
      return {
        id: row.id,
        ...data,
        cover: cover
          ? {
              kind: cover.kind,
              url: '/media/covers/works/' + cover.file,
              bg: cover.bg,
              captured: cover.captured,
            }
          : null,
        external: row.kind !== 'lab',
        url: new URL(row.url, origin).href,
        version: row.rev,
        reviewed: row.reviewed,
        verified: row.verified_until > Date.now(),
        creator: row.creatorId ? { id: row.creatorId, name: row.creatorName, github: row.github } : null,
        likes: row.likes,
        replies: row.replies,
      }
    })
}

export function clearCover(db, dir, user, id, reason = '') {
  const note =
    reason === undefined || reason === null || String(reason).trim() === ''
      ? ''
      : input(reason, '原因', 240)
  let file = null
  atomic(db, () => {
    const work = db.prepare("SELECT * FROM works WHERE id=? AND kind!='lab' AND id NOT GLOB 'dir-*'").get(id)
    if (!work) fail(404, '作品不存在。')
    const isReviewer = Boolean(user && ['reviewer', 'admin'].includes(user.role))
    const isVerifiedAuthor = Boolean(
      user && work.owner === user.id && work.kind === 'author' && work.verified_until > Date.now()
    )
    if (!isReviewer && !isVerifiedAuthor) fail(403, '只有审核员或已认领作者可以清除作品封面。')
    const data = JSON.parse(work.data)
    if (typeof data.cover?.file === 'string' && WORK_COVER_FILE_PATTERN.test(data.cover.file)) {
      file = data.cover.file
    }
    delete data.cover
    const now = Math.max(Date.now(), work.updated + 1)
    db.prepare('UPDATE works SET data=?,updated=? WHERE id=?').run(JSON.stringify(data), now, id)
    record(db, id, user.id, '清除封面', note)
  })
  if (file && dir) rmSync(join(dir, 'covers', file), { force: true })
  return { ok: true }
}

function privateWork(db, row) {
  const now = Date.now()
  const history = db
    .prepare(
      `SELECT at,rev,action,note,release FROM history
    WHERE work=? ORDER BY id DESC LIMIT 12`
    )
    .all(row.id)
  const renewRow = db
    .prepare(
      `SELECT at,note FROM history
    WHERE work=? AND action='申请续期' AND at>=? ORDER BY id DESC LIMIT 1`
    )
    .get(row.id, row.reviewed ?? 0)
  return {
    id: row.id,
    url: row.url,
    ...workData(row),
    role: row.kind,
    status: row.status,
    revision: row.rev,
    updated: row.updated,
    verifiedUntil: row.verified_until,
    reason: row.reason,
    result: row.result,
    checked: row.checked,
    reviewed: row.reviewed,
    expiresAt: row.kind !== 'lab' && row.reviewed ? row.reviewed + REVIEW_LIFE : null,
    expiringSoon: Boolean(
      row.status === 'active' &&
        row.kind !== 'lab' &&
        row.reviewed &&
        row.reviewed <= now - (REVIEW_LIFE - RENEW_WINDOW)
    ),
    renewRequested: renewRow ? { at: renewRow.at, note: renewRow.note } : null,
    history,
  }
}

function visitSummary(db, id, today) {
  const daily = Array(30).fill(0)
  for (const { day, opens } of db
    .prepare('SELECT day,opens FROM visits WHERE work=? AND day BETWEEN ? AND ?')
    .all(id, today - 29, today))
    daily[today - day] = opens
  return { today, daily, opens: daily.reduce((n, v) => n + v, 0) }
}

export function studio(db, user) {
  const today = Math.floor(Date.now() / DAY)
  return db
    .prepare('SELECT * FROM works WHERE owner=? ORDER BY updated DESC')
    .all(user.id)
    .map((row) => ({
      ...privateWork(db, row),
      hookUntil: row.hook_until,
      ...visitSummary(db, row.id, today),
      saves: db.prepare("SELECT count(*) n FROM reactions WHERE work=? AND kind='save'").get(row.id).n,
    }))
}

export function reviewQueue(db, user) {
  reviewer(user)
  return db
    .prepare(
      `SELECT w.*,u.name AS by_name FROM works w LEFT JOIN users u ON u.id=w.owner
    WHERE w.kind!='lab' AND w.id NOT GLOB 'dir-*' AND w.status IN ('pending','active','paused') ORDER BY w.updated`
    )
    .all()
    .map((row) => ({
      ...privateWork(db, row),
      self: user.id === row.owner,
      submitter: row.by_name,
      assertion: row.assertion,
      changed: Boolean(row.changed),
      failures: row.failures,
      nextCheck: row.next_check,
    }))
}

function checkView(work, body) {
  if (work.rev !== body.revision || work.updated !== body.updated || work.status !== body.status) {
    fail(409, '记录已变化，请刷新后再处理。')
  }
}

export function reviewWork(db, id, user, body) {
  reviewer(user)
  const work = db.prepare("SELECT * FROM works WHERE id=? AND kind!='lab' AND id NOT GLOB 'dir-*'").get(id)
  if (!work || !['pending', 'active', 'paused'].includes(work.status)) fail(409, '当前状态无法审核。')
  if (work.owner === user.id) fail(403, '请让另一名审核员处理自己的作品。')
  checkView(work, body)
  if (work.checked !== body.checked) fail(409, '巡检结果已变化，请重新查看。')
  const lastHistory = db.prepare('SELECT max(at) AS at FROM history WHERE work=?').get(id)?.at ?? 0
  const now = Math.max(Date.now(), work.updated + 1, lastHistory + 1)
  if (body.decision === 'assertion') {
    if (work.status !== 'paused' || !work.failures || !work.assertion) fail(409, '当前无需修正检查条件。')
    const assertion = body.assertion ? input(body.assertion, '页面核对文字', 100) : ''
    if (assertion === work.assertion) fail(400, '请修改原有条件。')
    const note = input(body.note, '修改依据', 240)
    db.prepare('UPDATE works SET assertion=?,updated=?,next_check=?,digest=NULL WHERE id=?').run(
      assertion,
      now,
      now,
      id
    )
    return record(db, id, user.id, '修正检查条件，等待复检', note)
  }
  if (body.decision === 'changes') {
    const note = input(body.note, '原因', 240)
    const status = work.owner ? 'changes' : 'paused'
    db.prepare('UPDATE works SET status=?,reason=?,updated=?,hook=NULL,hook_until=NULL WHERE id=?').run(
      status,
      note,
      now,
      id
    )
    return record(db, id, user.id, work.owner ? '退回修改' : '暂停推荐', note)
  }
  if (body.decision !== 'approve' || body.content !== true || body.functional !== true) {
    fail(400, '请完成内容授权及核心操作两项核对。')
  }
  if (work.owner && !db.prepare("SELECT id FROM users WHERE id=? AND state='active'").get(work.owner)) {
    fail(409, '投稿账号已停用，不能收录。')
  }
  if (work.status === 'paused' && work.failures) fail(409, '请等待外站复检通过后再恢复。')
  const note = input(body.note, '审核依据', 240)
  mergeDirectory(db, work)
  const assertion = body.assertion ? input(body.assertion, '页面核对文字', 100) : ''
  db.prepare('DELETE FROM claims WHERE work=? AND proved IS NOT NULL').run(id)
  db.prepare(
    `UPDATE works SET status='active',reason='',reviewed=?,updated=?,next_check=?,changed=0,
      failures=0,assertion=?,digest=NULL,checked=NULL,result=NULL WHERE id=?`
  ).run(now, now, now, assertion, id)
  // Only the first public approval of an author's own submission is a new work.
  // Resolve the title from the live feed when reading, so withdrawals leave no copy.
  if (work.kind === 'author' && work.owner && work.reviewed == null) {
    db.prepare(`INSERT INTO notices(at,user,message,work)
      SELECT ?, f.follower, '你关注的作者发布了新作品。', ?
      FROM follows f JOIN users u ON u.id=f.follower AND u.state='active'
      WHERE f.target=?`).run(now, id, work.owner)
  }
  if (work.kind === 'author' && work.owner) {
    grantCreatorQuota(db, work.owner)
  }
  return record(db, id, user.id, work.reviewed ? '复审通过' : '审核通过', note)
}

function release(db, work, body, actor, hook) {
  const tag = input(body.release, '发布版本', 48)
  const prior = db.prepare('SELECT rev FROM history WHERE work=? AND release=?').get(work.id, tag)
  if (prior) return { id: work.id, revision: prior.rev, duplicate: true }
  if (!hook) checkView(work, body)
  if (!['active', 'paused', 'changes'].includes(work.status)) fail(409, '请先完成当前版本的复审。')
  const note = input(body.note, '改动说明', 240)
  db.prepare("UPDATE works SET status='pending',reason='',rev=rev+1,updated=? WHERE id=?").run(
    Date.now(),
    work.id
  )
  return record(db, work.id, actor, hook ? '自动发布通知' : '更新送审', note, tag)
}

export function releaseHook(db, id, secret, body) {
  const work = db
    .prepare(
      `SELECT w.* FROM works w JOIN users u ON u.id=w.owner WHERE w.id=? AND
    w.hook=? AND w.hook_until>? AND w.verified_until>? AND u.state='active'`
    )
    .get(id, digest(secret), Date.now(), Date.now())
  if (!work) fail(401, '发布凭据无效或已过期。')
  return release(db, work, body, work.owner, true)
}

export function requestRenew(db, id, user, body) {
  const work = db.prepare("SELECT * FROM works WHERE id=? AND owner=? AND kind!='lab'").get(id, user.id)
  if (!work) fail(404, '没有可申请续期的投稿。')
  const now = Date.now()
  if (!(work.verified_until > now)) fail(403, '请先完成目录认领后再申请续期。')
  if (work.status !== 'active' || !work.reviewed || work.reviewed > now - (REVIEW_LIFE - RENEW_REQUEST_WINDOW)) {
    fail(409, '仅在架且距复审到期不足 21 天的作品可申请续期。')
  }
  const existing = db
    .prepare("SELECT id FROM history WHERE work=? AND action='申请续期' AND at>=? LIMIT 1")
    .get(id, work.reviewed)
  if (existing) fail(409, '本复审周期内已提交过续期申请，请等待审核员复核。')
  const note = input(body.note, '续期说明', 240)
  record(db, id, user.id, '申请续期', note)
  return { ok: true, id }
}

export function editWork(db, id, user, action, body) {
  const work = db.prepare('SELECT * FROM works WHERE id=? AND owner=?').get(id, user.id)
  if (!work) fail(404, '没有可维护的投稿。')
  if (action === 'release' || action === 'hook') {
    if (work.verified_until <= Date.now()) fail(403, '请先完成目录认领。')
    if (action === 'release') return release(db, work, body, user.id, false)
    checkView(work, body)
    if (typeof body.enable !== 'boolean') fail(400, '请选择凭据操作。')
    if (body.enable && !['active', 'paused'].includes(work.status)) fail(409, '请先完成审核。')
    const key = body.enable === true ? token() : null
    db.prepare('UPDATE works SET hook=?,hook_until=?,updated=? WHERE id=?').run(
      key && digest(key),
      key && work.verified_until,
      Math.max(Date.now(), work.updated + 1),
      id
    )
    logEvent(db, user.id, key ? '签发发布凭据' : '停用发布凭据', work.id)
    return { key }
  }
  checkView(work, body)
  if (action === 'withdraw' && work.status !== 'withdrawn') {
    db.prepare(
      `UPDATE works SET status='withdrawn',reason='',hook=NULL,hook_until=NULL,verified_until=NULL,
      updated=? WHERE id=?`
    ).run(Date.now(), id)
    db.prepare('DELETE FROM claims WHERE work=?').run(id)
    return record(db, id, user.id, '撤回投稿')
  }
  if (action === 'edit' && work.status !== 'pending') {
    db.prepare("UPDATE works SET data=?,rev=rev+1,status='pending',reason='',updated=? WHERE id=?").run(
      details(body),
      Date.now(),
      id
    )
    return record(db, id, user.id, '修订后送审')
  }
  fail(409, '当前状态不允许此操作。')
}
