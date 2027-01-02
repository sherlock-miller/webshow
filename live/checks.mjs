import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { atomic, checkClock, cleanup, DAY, fail, logEvent, notify } from './db.mjs'
import { reviewer, token } from './auth.mjs'
import { verificationCandidates } from './probe.mjs'

const worker = fileURLToPath(new URL('probe.mjs', import.meta.url))
export const CHECK_INTERVAL = 12 * 3600000
export const REVIEW_LIFE = 90 * DAY
export const RENEW_WINDOW = 15 * DAY
export const RENEW_REQUEST_WINDOW = 21 * DAY
const hour = 3600000
export function isolatedProbe(job) {
  return new Promise((resolve, reject) => {
    const child = fork(worker, [], {
      env: {},
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      windowsHide: true,
      execArgv: ['--permission', '--allow-fs-read=' + worker, '--max-old-space-size=48'],
    })
    const alarm = setTimeout(() => child.kill('SIGKILL'), 12000)
    child.once('message', resolve)
    child.once('error', reject)
    child.once('exit', () => {
      clearTimeout(alarm)
      reject(new Error('巡检子进程未返回结果'))
    })
    child.send(job, (err) => {
      if (err) reject(err)
    })
  })
}

function apply(db, previous, result, now) {
  const work = db.prepare('SELECT * FROM works WHERE id=?').get(previous.id)
  if (
    !work ||
    work.rev !== previous.rev ||
    work.status !== previous.status ||
    work.assertion !== previous.assertion ||
    work.reviewed !== previous.reviewed ||
    work.checked !== previous.checked
  )
    return
  const failures = result.ok ? 0 : work.failures + 1
  const pause = work.status === 'active' && (failures >= 3 || result.blocked)
  const changed = Boolean(result.ok && work.digest && result.digest !== work.digest)
  const status = pause ? 'paused' : work.status
  const delay = result.blocked ? DAY : failures && failures < 3 ? failures * hour : CHECK_INTERVAL
  db.prepare(
    `UPDATE works SET checked=?,next_check=?,failures=?,result=?,digest=coalesce(?,digest),
    changed=max(changed,?),status=?,reason=? WHERE id=?`
  ).run(
    now,
    now + delay,
    failures,
    result.reason,
    result.digest ?? null,
    +changed,
    status,
    pause ? result.reason : work.reason,
    work.id
  )
  let message
  if (pause) message = '自动暂停推荐'
  else if (result.ok && work.failures && work.status === 'paused') message = '复检可达，等待人工复审'
  else if (changed && !work.changed) message = '网页文字发生变化，待核对'
  else if (!result.ok && failures === 1) message = '首次巡检异常'
  if (message) {
    logEvent(db, null, message, work.id, result.reason)
    notify(
      db,
      work.owner,
      '《' + JSON.parse(work.data).name + '》' + message + '。' + result.reason,
      work.id
    )
  }
}

export function expireReviews(db, now) {
  const stale = db
    .prepare(
      `SELECT id,owner,data FROM works WHERE status='active' AND kind!='lab'
    AND reviewed<=?`
    )
    .all(now - REVIEW_LIFE)
  for (const row of stale) {
    db.prepare("UPDATE works SET status='paused',reason='人工复审已到期' WHERE id=?").run(row.id)
    logEvent(db, null, '人工复审已到期', row.id)
    notify(db, row.owner, '《' + JSON.parse(row.data).name + '》已到复审日期，暂停推荐。', row.id)
  }
}

export function warnExpiringReviews(db, now = Date.now()) {
  const expiring = db
    .prepare(
      `SELECT id,owner,data,reviewed FROM works WHERE status='active' AND kind!='lab'
    AND reviewed IS NOT NULL AND reviewed<=? AND reviewed>?`
    )
    .all(now - (REVIEW_LIFE - RENEW_WINDOW), now - REVIEW_LIFE)
  const warned = db.prepare("SELECT 1 FROM events WHERE action='临期提醒' AND target=? AND at>=? LIMIT 1")
  for (const row of expiring) {
    if (warned.get(row.id, row.reviewed)) continue
    logEvent(db, null, '临期提醒', row.id)
    if (row.owner) {
      notify(
        db,
        row.owner,
        '《' + JSON.parse(row.data).name + '》距 90 天复审到期不足 15 天，若核心操作未变可在投稿记录中一键申请续期。',
        row.id
      )
    }
  }
}

export function createChecks(
  db,
  { probe = isolatedProbe, enabled = true, connected = () => true, now = Date.now } = {}
) {
  const inFlight = new Set()
  const online = () => enabled && connected()
  let timer,
    ticking = false,
    closing = false
  function approved(id) {
    return (
      db
        .prepare(
          `SELECT * FROM works WHERE id=? AND kind!='lab' AND reviewed IS NOT NULL
      AND status IN ('active','paused')`
        )
        .get(id) || fail(409, '只能检查已通过人工审核的原站。')
    )
  }
  async function run(work, job) {
    if (!online() || closing) fail(503, '当前环境未启用外站访问。')
    if (inFlight.has(work.id) || inFlight.size >= 2) fail(429, '已有检查在进行，请稍后再试。')
    inFlight.add(work.id)
    try {
      return await probe(job)
    } catch {
      // An internal outage is not evidence that the author's site is broken.
      fail(503, '巡检服务暂不可用，请联系运营者。')
    } finally {
      inFlight.delete(work.id)
    }
  }
  async function check(id, actor) {
    const work = approved(id)
    if (actor) {
      reviewer(actor)
      if (work.checked > now() - 60000) fail(429, '同一入口每分钟最多手动检查一次。')
      logEvent(db, actor.id, '手动巡检', id)
    }
    const result = await run(work, { url: work.url, assertion: work.assertion })
    atomic(db, () => apply(db, work, result, now()))
    return { ok: result.ok, reason: result.reason }
  }
  function challenge(id, user) {
    const work = approved(id)
    const existing = db
      .prepare('SELECT * FROM claims WHERE work=? AND user=? AND expires>?')
      .get(id, user.id, now())
    const proof = existing?.token ?? 'webshow-' + token()
    const expires = existing?.expires ?? now() + DAY
    if (!existing)
      db.prepare('INSERT OR REPLACE INTO claims(work,user,token,expires) VALUES(?,?,?,?)').run(
        id,
        user.id,
        proof,
        expires
      )
    const urls = verificationCandidates(work.url)
    return { url: urls[0], urls, proof, expires }
  }
  async function verify(id, user, stillAuthorized) {
    const work = approved(id)
    const row = db
      .prepare('SELECT * FROM claims WHERE work=? AND user=? AND expires>?')
      .get(id, user.id, now())
    if (!row) fail(409, '请重新申请验证文件。')
    const urls = verificationCandidates(work.url)
    let result
    let lastFailure
    for (const url of urls) {
      result = await run(work, { url, proof: row.token })
      if (result.ok) break
      if (!lastFailure || (lastFailure.reason === 'HTTP 404' && result.reason !== 'HTTP 404')) {
        lastFailure = result
      }
    }
    if (!result.ok) fail(422, (lastFailure ?? result).reason + '，请核对验证文件后再试。')
    return atomic(db, () => {
      if (!stillAuthorized()) fail(401, '登录已过期。')
      const current = approved(id)
      if (
        current.rev !== work.rev ||
        !db
          .prepare(
            `UPDATE claims SET proved=? WHERE work=? AND user=?
        AND token=? AND expires>?`
          )
          .run(now(), id, user.id, row.token, now()).changes
      )
        fail(409, '记录已变化，请重新验证。')
      if (work.owner === user.id) {
        if (current.owner !== user.id) fail(409, '维护人已变化。')
        grant(db, id, user.id, user.id, now())
        return { granted: true }
      }
      logEvent(db, user.id, '申请接管', id)
      return { granted: false }
    })
  }
  async function tick() {
    if (closing || ticking) return
    ticking = true
    try {
      const time = now()
      checkClock(db, time)
      const cleaned = db.prepare("SELECT value FROM maintenance WHERE key='cleanup'").get()
      if (!cleaned || cleaned.value < time - hour) cleanup(db, time)
      atomic(db, () => {
        expireReviews(db, time)
        warnExpiringReviews(db, time)
      })
      if (online()) {
        const due = db
          .prepare(
            `SELECT id,url FROM works WHERE status IN ('active','paused')
          AND kind!='lab' AND next_check<=? ORDER BY next_check LIMIT 16`
          )
          .all(time)
        const hosts = new Set()
        const queue = []
        for (const item of due) {
          const host = new URL(item.url).hostname
          if (hosts.has(host) || inFlight.has(item.id)) continue
          hosts.add(host)
          queue.push(item.id)
          if (queue.length >= 2 - inFlight.size) break
        }
        if (queue.length && inFlight.size < 2) {
          const outcomes = await Promise.allSettled(queue.map((id) => check(id)))
          if (outcomes.some((r) => r.status === 'rejected')) throw new Error('巡检任务异常')
        }
      }
      db.prepare("INSERT OR REPLACE INTO maintenance(key,value) VALUES('tick',?)").run(now())
    } finally {
      ticking = false
    }
  }
  function start() {
    const cycle = () => tick().catch(() => console.error('巡检任务异常，将在下一轮重试。'))
    timer = setInterval(cycle, 30000).unref()
    void cycle()
  }
  async function stop() {
    closing = true
    clearInterval(timer)
    while (ticking || inFlight.size) await new Promise((resolve) => setTimeout(resolve, 25))
  }
  return {
    start,
    stop,
    check,
    challenge,
    verify,
    tick,
    get enabled() {
      return online()
    },
  }
}

function grant(db, id, user, actor, now) {
  const row = db.prepare('SELECT owner,data,updated FROM works WHERE id=?').get(id)
  db.prepare(
    `UPDATE works SET owner=?,kind='author',verified_until=?,hook=NULL,hook_until=NULL,updated=? WHERE id=?`
  ).run(user, now + 90 * DAY, Math.max(now, row.updated + 1), id)
  db.prepare('DELETE FROM claims WHERE work=?').run(id)
  logEvent(db, actor, '作者认领', id, String(user))
  const name = JSON.parse(row.data).name
  if (row.owner !== user) notify(db, row.owner, '《' + name + '》已交给验证通过的作者维护。', id)
  notify(db, user, '《' + name + '》已完成目录认领，90 天内可提交发布通知。', id)
}

export function settleClaim(db, actor, work, user, approve, proved) {
  reviewer(actor)
  if (actor.id === user) fail(403, '不能审核自己的申请。')
  const row = db
    .prepare(
      `SELECT c.* FROM claims c JOIN works w ON c.work=w.id JOIN users u ON c.user=u.id
    WHERE c.work=? AND c.user=? AND c.proved IS NOT NULL AND c.expires>? AND u.state='active'
    AND w.status IN ('active','paused')`
    )
    .get(work, user, Date.now())
  if (!row || proved !== row.proved) fail(409, '申请已过期或状态已变化。')
  if (approve) grant(db, work, user, actor.id, Date.now())
  else {
    db.prepare('DELETE FROM claims WHERE work=? AND user=?').run(work, user)
    logEvent(db, actor.id, '拒绝认领', work, String(user))
    notify(db, user, '认领申请未通过，请联系运营者核对目录管理权。', work)
  }
  return { ok: true }
}
