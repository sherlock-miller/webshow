import { atomic, dataRoot, fail } from './db.mjs'
import {
  authenticate,
  identity,
  issueMemberInvite,
  requireUser,
  reviewer,
  sessionCookie,
  sessionSecret,
  digest,
  token,
} from './auth.mjs'
import {
  clearCover,
  editWork,
  feed,
  handleNomination,
  nominate,
  releaseHook,
  requestRenew,
  reviewWork,
  studio,
  submit,
  syncCreatorQuota,
} from './works.mjs'
import { settleClaim } from './checks.mjs'
import { githubActions } from './github.mjs'
import { directoryEntry } from './directory.mjs'
import {
  circle,
  deleteCollection,
  findPerson,
  follow,
  discussion,
  importSaves,
  interaction,
  listCollections,
  manage,
  moderateComment,
  moderation,
  positiveId,
  preferences,
  profileSummary,
  publicProfile,
  removeComment,
  resolveReport,
  reviewCollection,
  reviewProfile,
  saveCollection,
  updateProfile,
} from './community.mjs'

export async function readJSON(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    fail(415, '请提交 JSON 数据。')
  }
  if (Number(req.headers['content-length']) > 16384) fail(413, '请求过大。')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16384) fail(413, '请求过大。')
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {
    /* return one consistent validation error */
  }
  fail(400, '无效的 JSON 对象。')
}

export function limiter(time = Date.now) {
  const limits = new Map()
  return (key, max, period = 60000) => {
    const now = time()
    let count = limits.get(key)
    if (!count || count.reset <= now) {
      if (limits.size >= 20000) {
        for (const [k, v] of limits) if (v.reset <= now) limits.delete(k)
        if (limits.size >= 20000) fail(429, '服务繁忙，请稍后重试。')
      }
      count = { hits: 0, reset: now + period }
      limits.set(key, count)
    }
    if (++count.hits > max) fail(429, '操作过于频繁，请稍后重试。')
  }
}

export function createAPI(db, checks, config, githubFetch, dir = dataRoot()) {
  const limit = limiter()
  const github = githubActions(db, config, githubFetch)
  return async function api(req, res, url, client) {
    const { pathname: path, origin, searchParams } = url
    const secure = url.protocol === 'https:'
    const session = sessionSecret(secure, req)
    const write = req.method === 'POST'
    limit('api:' + client, 480)
    if (!write) {
      if (path === '/api/feed') return { sites: feed(db, origin) }
      if (path === '/api/directory') return directoryEntry(db, searchParams.get('site'))
      const user = identity(db, session)
      if (path === '/api/session')
        return {
          user,
          profile: profileSummary(db, user),
          circle: circle(db, user),
          githubEnabled: Boolean(config.github && origin === config.origin),
          ...preferences(db, user),
          contact: config.contact,
          checks: checks.enabled,
          origin: config.origin,
          policy: config.policy,
        }
      const userProfile = path.match(/^\/api\/users\/([^/]+)$/)
      if (userProfile) {
        let name
        try {
          name = decodeURIComponent(userProfile[1])
        } catch {
          fail(400, '无效用户名。')
        }
        return publicProfile(db, name, user, origin)
      }
      if (path === '/api/collections') {
        return listCollections(db, user, searchParams)
      }
      const thread = path.match(/^\/api\/works\/([\w-]+)\/comments$/)
      if (thread)
        return discussion(
          db,
          user,
          thread[1],
          positiveId(Number(searchParams.get('before') ?? Number.MAX_SAFE_INTEGER))
        )
      requireUser(user)
      if (path === '/api/studio') return { items: studio(db, user) }
      if (path === '/api/notices')
        return {
          items: db
            .prepare(
              `SELECT n.id,n.at,n.message,n.work,n.seen,u.name AS actor,u.id AS actorId,g.login AS github
        FROM notices n LEFT JOIN follows f ON f.notice=n.id
        LEFT JOIN users u ON f.follower=u.id AND u.state='active'
        LEFT JOIN github_profiles g ON g.user=u.id
        WHERE n.user=? ORDER BY n.id DESC LIMIT 100`
            )
            .all(user.id),
        }
      if (path === '/api/review') return moderation(db, user)
      if (path === '/api/manage') return manage(db, user)
      fail(404, '接口不存在。')
    }
    limit('write:' + client, 100)
    const hook = path.match(/^\/api\/hooks\/([\w-]+)$/)
    if (hook) {
      limit('hook:' + client, 20)
      const key = req.headers.authorization?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/)?.[1]
      if (!key || req.headers.cookie || req.headers.origin) fail(401, '需要独立的发布凭据。')
      const body = await readJSON(req)
      return atomic(db, () => releaseHook(db, hook[1], key, body))
    }
    if (
      req.headers.origin !== origin ||
      req.headers['x-webshow'] !== '1' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
    ) {
      fail(403, '请从本站发起操作。')
    }
    const body = await readJSON(req)
    const user = identity(db, session)
    const auth = path.match(/^\/api\/auth\/(register|login|logout|recover|password|delete)$/)
    if (auth && auth[1] !== 'logout') {
      limit('auth:' + client, 18, 10 * 60000)
      if (typeof body.name === 'string')
        limit('name:' + body.name.slice(0, 48).trim().normalize('NFKC').toLowerCase(), 10, 10 * 60000)
    }
    if (user && req.headers['x-webshow-csrf'] !== user.csrf) fail(403, '登录状态已改变，请刷新后重试。')
    if (auth) {
      const result = await authenticate(db, auth[1], body, session)
      res.setHeader('Set-Cookie', sessionCookie(secure, result.secret))
      return result.data
    }
    const guestOAuth = path.match(/^\/api\/github\/login\/(start|exchange|confirm|cancel)$/)
    if (guestOAuth) {
      if (user || origin !== config.origin || !config.github) fail(409, '请检查 GitHub 登录配置和当前会话。')
      limit('github-login:' + client, 30, 600000)
      const start = guestOAuth[1] === 'start'
      const nonce = start ? token() : session
      if (!nonce || nonce.length !== 43) fail(409, '请重新发起 GitHub 登录。')
      const result = await github({ csrf: digest('visitor-' + nonce), guest: true }, guestOAuth[1], body, () => true)
      if (start) res.setHeader('Set-Cookie', sessionCookie(secure, nonce))
      if (guestOAuth[1] === 'confirm') {
        res.setHeader('Set-Cookie', sessionCookie(secure, result.secret))
        return result.data
      }
      return result
    }
    const route = path.match(/^\/api\/works\/([\w-]+)\/([a-z]+)$/)
    const [, id, action] = route || []
    if (action === 'open') {
      limit('open:' + client, 45)
      return interaction(db, user, id, action, body)
    }
    if (path === '/api/nominations') {
      limit('nominate:' + client, 5, 3600000)
      return atomic(db, () => nominate(db, body, config.origin))
    }
    requireUser(user)
    limit('user:' + user.id, 75)
    const oauth = path.match(/^\/api\/github\/(start|exchange|confirm|cancel|unlink)$/)
    if (oauth) {
      if (oauth[1] !== 'unlink' && origin !== config.origin) fail(403, '请在服务主入口完成 GitHub 授权。')
      limit('github:' + user.id, 24, 600000)
      return github(user, oauth[1], body, () => identity(db, session)?.id === user.id)
    }
    if (path === '/api/people') {
      limit('people:' + user.id, 20)
      return findPerson(db, body)
    }
    if (path === '/api/follow') {
      limit('follow:' + user.id, 30)
      return atomic(db, () => follow(db, user, body))
    }
    const coverClear = path.match(/^\/api\/works\/([\w-]+)\/cover\/clear$/)
    if (coverClear) {
      return clearCover(db, dir, user, coverClear[1], body.reason)
    }
    if (action === 'check') {
      reviewer(user)
      limit('check:' + user.id, 15)
      return checks.check(id, user)
    }
    if (action === 'verify') {
      limit('verify:' + user.id, 8, 600000)
      limit('proof:' + id, 10, 600000)
      return checks.verify(id, user, () => identity(db, session)?.id === user.id)
    }
    return atomic(db, () => {
      if (path === '/api/studio') {
        limit('submit:' + user.id, 12, 3600000)
        return submit(db, user, body, config.origin)
      }
      if (path === '/api/profile') {
        limit('profile:' + user.id, 10, 10 * 60000)
        return updateProfile(db, user, body)
      }
      if (path === '/api/invites/member') {
        limit('member-invite:' + user.id, 5, 3600000)
        syncCreatorQuota(db, user.id)
        return issueMemberInvite(db, user)
      }
      if (path === '/api/saves/import') {
        limit('saves-import:' + user.id, 6, 10 * 60000)
        return importSaves(db, user, body.urls)
      }
      if (path === '/api/collections') {
        limit('collections:' + user.id, 20, 10 * 60000)
        return saveCollection(db, user, body)
      }
      const deleteCollectionRoute = path.match(/^\/api\/collections\/([\w-]+)\/delete$/)
      if (deleteCollectionRoute) {
        return deleteCollection(db, user, deleteCollectionRoute[1])
      }
      const reviewCollectionRoute = path.match(/^\/api\/review\/collections\/([\w-]+)$/)
      if (reviewCollectionRoute) {
        return reviewCollection(db, user, reviewCollectionRoute[1], body)
      }
      if (path === '/api/notices/read') {
        db.prepare('UPDATE notices SET seen=1 WHERE user=? AND id<=?').run(user.id, positiveId(body.through))
        return { ok: true }
      }
      if (path === '/api/comments/delete') return removeComment(db, user, body.id)
      if (path === '/api/review/comment') return moderateComment(db, user, body)
      if (path === '/api/review/report') return resolveReport(db, user, body)
      if (path === '/api/review/claim') {
        return settleClaim(db, user, body.work, positiveId(body.user), body.approve === true, body.proved)
      }
      const nomination = path.match(/^\/api\/review\/nominations\/(\d+)$/)
      if (nomination) {
        return handleNomination(db, user, Number(nomination[1]), body)
      }
      const reviewProfileRoute = path.match(/^\/api\/review\/profiles\/(\d+)$/)
      if (reviewProfileRoute) {
        return reviewProfile(db, user, positiveId(Number(reviewProfileRoute[1])), body)
      }
      const management = path.match(/^\/api\/manage\/(invite|revoke|access)$/)
      if (management) {
        limit('manage:' + user.id, 30)
        return manage(db, user, management[1], body)
      }
      if (action === 'review') return reviewWork(db, id, user, body)
      if (action === 'renew') {
        limit('renew:' + user.id, 10, 3600000)
        return requestRenew(db, id, user, body)
      }
      if (action === 'challenge') return checks.challenge(id, user)
      if (['edit', 'release', 'withdraw', 'hook'].includes(action)) return editWork(db, id, user, action, body)
      if (['like', 'save', 'comment', 'report'].includes(action)) {
        if (['comment', 'report'].includes(action)) limit('social:' + user.id, 18, 3600000)
        return interaction(db, user, id, action, body)
      }
      fail(404, '接口不存在。')
    })
  }
}
