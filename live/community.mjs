import { DAY, fail, logEvent, notify } from './db.mjs'
import { input, requireUser, reviewer, admin, issueInvite, setAccess, token, username } from './auth.mjs'
import { creatorWorks, publicWork, reviewQueue, syncCreatorQuota } from './works.mjs'
import { directoryWork, resolveSaveTarget, savedDirectoryEntry } from './directory.mjs'

export function positiveId(value) {
  if (!Number.isSafeInteger(value) || value < 1) fail(400, '无效编号。')
  return value
}

export function preferences(db, user) {
  const result = { likes: [], saves: [], savedDirectory: [], unread: 0 }
  if (!user) return result
  for (const row of db.prepare('SELECT work,kind FROM reactions WHERE user=? ORDER BY at DESC').all(user.id)) {
    result[row.kind + 's'].push(row.work)
  }
  for (const id of result.saves) {
    const entry = savedDirectoryEntry(db, id)
    if (entry) result.savedDirectory.push(entry)
  }
  result.unread = db.prepare('SELECT count(*) n FROM notices WHERE user=? AND seen=0').get(user.id).n
  return result
}

export function importSaves(db, user, urls) {
  if (!Array.isArray(urls) || urls.length > 200) fail(400, '请提供不超过 200 条收藏网址。')
  let imported = 0
  let skipped = 0
  const now = Date.now()
  const insert = db.prepare("INSERT OR IGNORE INTO reactions(user,work,kind,at) VALUES (?,?,'save',?)")
  for (const raw of urls) {
    const target = resolveSaveTarget(db, raw)
    if (!target) {
      skipped++
      continue
    }
    if (target.directory) directoryWork(db, target.id, true)
    if (insert.run(user.id, target.id, now).changes) imported++
    else skipped++
  }
  return { imported, skipped, ...preferences(db, user) }
}

export function profileSummary(db, user) {
  if (!user) return null
  syncCreatorQuota(db, user.id)
  const row = db
    .prepare('SELECT bio,pending_bio,campus,featured_work,invite_quota FROM creator_profiles WHERE user=?')
    .get(user.id)
  return {
    bio: row?.bio ?? '',
    pendingBio: row?.pending_bio ?? null,
    campus: row?.campus ?? '',
    featuredWork: row?.featured_work ?? null,
    inviteQuota: row?.invite_quota ?? 0,
  }
}

export function publicProfile(db, name, viewer, origin) {
  const validName = username(name)
  const user = db
    .prepare(
      `SELECT u.id,u.name,g.login AS github FROM users u
       LEFT JOIN github_profiles g ON g.user=u.id
       WHERE u.name=? AND u.state='active'`
    )
    .get(validName)
  if (!user) fail(404, '创作者不存在或暂不可用。')
  const self = viewer?.id === user.id
  if (self) syncCreatorQuota(db, user.id)
  const row = db
    .prepare('SELECT bio,pending_bio,campus,featured_work,invite_quota FROM creator_profiles WHERE user=?')
    .get(user.id)
  const works = creatorWorks(db, user.id, origin)
  const featuredWork =
    row?.featured_work && works.some((w) => w.id === row.featured_work) ? row.featured_work : null
  const collections = db
    .prepare(
      `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
       FROM collections c JOIN users u ON u.id=c.owner
       WHERE c.owner=? AND c.visibility='public'
       ORDER BY c.kind='neighbours' DESC,c.reviewed DESC,c.updated DESC,c.id`
    )
    .all(user.id)
    .map((entry) => formatCollection(db, entry))
  const result = {
    id: user.id,
    name: user.name,
    github: user.github ?? null,
    bio: row?.bio ?? '',
    campus: row?.campus ?? '',
    featuredWork,
    works,
    collections,
  }
  if (self) {
    result.pendingBio = row?.pending_bio ?? null
    result.inviteQuota = row?.invite_quota ?? 0
  }
  return result
}

export function updateProfile(db, user, body) {
  syncCreatorQuota(db, user.id)
  db.prepare('INSERT OR IGNORE INTO creator_profiles(user) VALUES(?)').run(user.id)
  const current = db.prepare('SELECT * FROM creator_profiles WHERE user=?').get(user.id)
  let bio = current.bio
  let pendingBio = current.pending_bio
  let bioUpdated = current.bio_updated
  let campus = current.campus
  let featuredWork = current.featured_work
  const now = Date.now()
  if (body.bio !== undefined) {
    if (typeof body.bio !== 'string') fail(400, '请填写有效的个人简介，最多 160 个字符。')
    if (body.bio.trim() === '') {
      bio = ''
      pendingBio = null
      bioUpdated = now
    } else {
      const nextBio = input(body.bio, '个人简介', 160)
      if (nextBio === current.bio) {
        pendingBio = null
      } else {
        pendingBio = nextBio
        bioUpdated = now
      }
    }
  }
  if (body.campus !== undefined) {
    if (body.campus === null || (typeof body.campus === 'string' && body.campus.trim() === '')) {
      campus = ''
    } else {
      campus = input(body.campus, '高校标签', 24)
    }
  }
  if (body.featuredWork !== undefined) {
    if (body.featuredWork === null || body.featuredWork === '') {
      featuredWork = null
    } else {
      const workId = input(body.featuredWork, '代表作', 80)
      const owned = db
        .prepare("SELECT id FROM works WHERE id=? AND owner=? AND status='active'")
        .get(workId, user.id)
      if (!owned) fail(400, '代表作必须为本人名下的在架作品。')
      featuredWork = owned.id
    }
  }
  db.prepare(
    'UPDATE creator_profiles SET bio=?,pending_bio=?,bio_updated=?,campus=?,featured_work=? WHERE user=?'
  ).run(bio, pendingBio, bioUpdated, campus, featuredWork, user.id)
  logEvent(db, user.id, '更新个人资料', String(user.id))
  return profileSummary(db, user)
}

export function reviewProfile(db, user, targetUserId, body) {
  reviewer(user)
  const id = positiveId(targetUserId)
  if (id === user.id) fail(403, '请由其他审核员审核本人简介。')
  const row = db
    .prepare(
      `SELECT p.user,p.pending_bio FROM creator_profiles p JOIN users u ON u.id=p.user
       WHERE p.user=? AND u.state='active' AND p.pending_bio IS NOT NULL`
    )
    .get(id)
  if (!row) fail(409, '该简介已处理或不存在待审内容。')
  if (body.decision === 'approve') {
    db.prepare('UPDATE creator_profiles SET bio=pending_bio,pending_bio=NULL WHERE user=?').run(id)
    logEvent(db, user.id, '通过简介审核', String(id))
    notify(db, id, '你的创作者简介已通过审核并公开展示。')
    return { ok: true }
  }
  if (body.decision === 'reject') {
    const reason = input(body.reason ?? body.note, '退回原因', 240)
    db.prepare('UPDATE creator_profiles SET pending_bio=NULL WHERE user=?').run(id)
    logEvent(db, user.id, '退回简介审核', String(id), reason)
    notify(db, id, '你的创作者简介未通过审核。' + reason)
    return { ok: true }
  }
  fail(400, '不支持的审核决定。')
}

function formatCollection(db, row) {
  const items = []
  for (const item of db
    .prepare('SELECT target_url,note FROM collection_items WHERE collection=? ORDER BY pos')
    .all(row.id)) {
    const target = resolveSaveTarget(db, item.target_url)
    if (!target) continue
    items.push({
      url: item.target_url,
      note: item.note,
      workId: target.id,
      directory: target.directory,
    })
  }
  return {
    id: row.id,
    owner: row.owner,
    ownerName: row.ownerName,
    kind: row.kind,
    title: row.title,
    intro: row.intro,
    visibility: row.visibility,
    updated: row.updated,
    reviewed: row.reviewed,
    items,
  }
}

export function listCollections(db, user, query) {
  if (query.get('mine') === '1') {
    requireUser(user)
    const rows = db
      .prepare(
        `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
         FROM collections c JOIN users u ON u.id=c.owner
         WHERE c.owner=?
         ORDER BY c.kind='neighbours' DESC,c.updated DESC,c.id`
      )
      .all(user.id)
    return { collections: rows.map((row) => formatCollection(db, row)) }
  }
  const rawId = query.get('id')
  if (rawId !== null && rawId !== '') {
    const id = input(rawId, '圈子编号', 40)
    const row = db
      .prepare(
        `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
         FROM collections c JOIN users u ON u.id=c.owner
         WHERE c.id=? AND u.state='active'`
      )
      .get(id)
    if (!row) fail(404, '圈子不存在或暂不可用。')
    const allowed =
      row.visibility === 'public' ||
      user?.id === row.owner ||
      ['reviewer', 'admin'].includes(user?.role)
    if (!allowed) fail(404, '圈子不存在或暂不可用。')
    return { collection: formatCollection(db, row) }
  }
  const rows = db
    .prepare(
      `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
       FROM collections c JOIN users u ON u.id=c.owner
       WHERE c.visibility='public' AND u.state='active'
       ORDER BY c.reviewed DESC,c.updated DESC,c.id LIMIT 50`
    )
    .all()
  return { collections: rows.map((row) => formatCollection(db, row)) }
}

export function saveCollection(db, user, body) {
  requireUser(user)
  const kind = body.kind
  if (kind !== 'circle' && kind !== 'neighbours') fail(400, '请选择有效的圈子类型。')
  const now = Date.now()
  if (kind === 'neighbours') {
    const claimed = db
      .prepare(
        "SELECT 1 FROM works WHERE owner=? AND kind='author' AND status='active' AND verified_until>? LIMIT 1"
      )
      .get(user.id, now)
    if (!claimed) fail(403, '需至少拥有 1 件已认领的在架作品，才能创建站长邻站书单。')
  }
  const title = input(body.title, '圈名', 40)
  let intro = ''
  if (body.intro !== undefined && body.intro !== null) {
    if (typeof body.intro !== 'string') fail(400, '策展导语格式无效。')
    if (body.intro.trim() !== '') intro = input(body.intro, '策展导语', 200)
  }
  if (!Array.isArray(body.items) || !body.items.length) fail(400, '请至少添加 1 个在架收录站点。')
  const maxItems = kind === 'neighbours' ? 12 : 24
  const seen = new Set()
  const normalized = []
  for (const entry of body.items) {
    if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string') {
      fail(400, '请提供有效的站点条目。')
    }
    const target = resolveSaveTarget(db, entry.url)
    if (!target) fail(400, '仅支持收录当前在架的已核验站点。')
    const href = new URL(entry.url.trim()).href
    if (seen.has(href)) continue
    seen.add(href)
    let note = ''
    if (entry.note !== undefined && entry.note !== null) {
      if (typeof entry.note !== 'string') fail(400, '单站推荐语格式无效。')
      if (entry.note.trim() !== '') note = input(entry.note, '单站推荐语', 140)
    }
    normalized.push({ url: href, note })
  }
  if (!normalized.length) fail(400, '请至少添加 1 个在架收录站点。')
  if (normalized.length > maxItems) {
    fail(400, kind === 'neighbours' ? '站长邻站书单最多收录 12 个站点。' : '个人圈子最多收录 24 个站点。')
  }
  const visibility = body.requestPublic === true ? 'pending_public' : 'private'
  let id
  let isUpdate = false
  if (body.id !== undefined && body.id !== null && body.id !== '') {
    id = input(body.id, '圈子编号', 40)
    const existing = db.prepare('SELECT id,owner,kind FROM collections WHERE id=?').get(id)
    if (!existing) fail(404, '圈子不存在。')
    if (existing.owner !== user.id) fail(403, '只能编辑本人创建的圈子。')
    if (existing.kind !== kind) fail(400, '不能修改已有圈子的类型。')
    isUpdate = true
    db.prepare(
      'UPDATE collections SET title=?,intro=?,visibility=?,updated=?,reviewed=NULL WHERE id=?'
    ).run(title, intro, visibility, now, id)
  } else {
    const count = db
      .prepare('SELECT count(*) n FROM collections WHERE owner=? AND kind=?')
      .get(user.id, kind).n
    if (kind === 'neighbours' && count >= 1) {
      fail(409, '每位创作者最多创建 1 份站长邻站书单，请直接编辑现有书单。')
    }
    if (kind === 'circle' && count >= 20) {
      fail(409, '个人圈子数量已达 20 个上限。')
    }
    id = token(9)
    db.prepare(
      'INSERT INTO collections(id,owner,kind,title,intro,visibility,updated,reviewed) VALUES(?,?,?,?,?,?,?,NULL)'
    ).run(id, user.id, kind, title, intro, visibility, now)
  }
  db.prepare('DELETE FROM collection_items WHERE collection=?').run(id)
  const insertItem = db.prepare(
    'INSERT INTO collection_items(collection,pos,target_url,note) VALUES(?,?,?,?)'
  )
  for (let i = 0; i < normalized.length; i++) {
    insertItem.run(id, i, normalized[i].url, normalized[i].note)
  }
  logEvent(db, user.id, isUpdate ? '更新圈子' : '创建圈子', id, visibility)
  const saved = db
    .prepare(
      `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
       FROM collections c JOIN users u ON u.id=c.owner WHERE c.id=?`
    )
    .get(id)
  return { collection: formatCollection(db, saved) }
}

export function deleteCollection(db, user, id) {
  requireUser(user)
  const cid = input(id, '圈子编号', 40)
  const row = db.prepare('SELECT id,owner FROM collections WHERE id=?').get(cid)
  if (!row) fail(404, '圈子不存在。')
  if (row.owner !== user.id && user.role !== 'admin') fail(403, '仅创建者本人或管理员可删除此圈子。')
  db.prepare('DELETE FROM collections WHERE id=?').run(cid)
  logEvent(db, user.id, '删除圈子', cid)
  return { ok: true }
}

export function reviewCollection(db, user, id, body) {
  reviewer(user)
  const cid = input(id, '圈子编号', 40)
  const row = db
    .prepare(
      `SELECT c.id,c.owner,c.title FROM collections c JOIN users u ON u.id=c.owner
       WHERE c.id=? AND u.state='active' AND c.visibility='pending_public'`
    )
    .get(cid)
  if (!row) fail(409, '该圈子已处理或未申请公开。')
  if (row.owner === user.id) fail(403, '请由其他审核员审核本人创建的圈子。')
  if (body.decision === 'approve') {
    db.prepare("UPDATE collections SET visibility='public',reviewed=? WHERE id=?").run(Date.now(), cid)
    logEvent(db, user.id, '通过圈子审核', cid)
    notify(db, row.owner, '你的圈子《' + row.title + '》已通过审核并公开展示。')
    return { ok: true }
  }
  if (body.decision === 'reject') {
    const reason = input(body.reason ?? body.note, '退回原因', 240)
    db.prepare("UPDATE collections SET visibility='private',reviewed=NULL WHERE id=?").run(cid)
    logEvent(db, user.id, '退回圈子审核', cid, reason)
    notify(db, row.owner, '你的圈子《' + row.title + '》未通过公开审核。' + reason)
    return { ok: true }
  }
  fail(400, '不支持的审核决定。')
}

export function circle(db, user) {
  if (!user) return null
  const people = db.prepare(`
    WITH connections AS (
      SELECT target AS id,at,1 AS following,0 AS follower FROM follows WHERE follower=?
      UNION ALL
      SELECT follower,at,0,1 FROM follows WHERE target=?
    )
    SELECT u.id,u.name,g.login AS github,max(c.following) AS following,max(c.follower) AS follower
    FROM connections c JOIN users u ON u.id=c.id AND u.state='active'
    LEFT JOIN github_profiles g ON g.user=u.id GROUP BY u.id ORDER BY max(c.at) DESC,u.id
  `).all(user.id, user.id)
  const github = db.prepare('SELECT login FROM github_profiles WHERE user=?').get(user.id)?.login ?? null
  return { people, github }
}

export function findPerson(db, body) {
  const query = input(body.query, '用户名或 @GitHub 账号', 40).normalize('NFKC')
  const github = query.startsWith('@')
  const person = db.prepare(`
    SELECT u.id,u.name,g.login AS github FROM users u LEFT JOIN github_profiles g ON g.user=u.id
    WHERE u.state='active' AND ${github ? 'g.login' : 'u.name'}=?
  `).get(github ? query.slice(1) : query)
  return { person: person ?? null }
}

export function follow(db, user, body) {
  const id = positiveId(body.id)
  if (id === user.id || typeof body.on !== 'boolean') fail(400, '请选择其他用户和有效的关注操作。')
  if (!db.prepare("SELECT id FROM users WHERE id=? AND name=? AND state='active'").get(id, input(body.name, '用户名', 40)))
    fail(404, '该账号暂不可用。')
  if (!body.on) {
    db.prepare('DELETE FROM follows WHERE follower=? AND target=?').run(user.id, id)
  } else {
    const now = Date.now()
    const added = db.prepare('INSERT OR IGNORE INTO follows(follower,target,at) VALUES(?,?,?)').run(user.id, id, now)
    if (added.changes) {
      const notice = db.prepare('INSERT INTO notices(at,user,message) VALUES(?,?,?)').run(now, id, '关注了你')
      db.prepare('UPDATE follows SET notice=? WHERE follower=? AND target=?').run(notice.lastInsertRowid, user.id, id)
    }
  }
  return { circle: circle(db, user) }
}

export function interaction(db, user, id, action, body) {
  const directory = id.startsWith('dir-')
  if (directory && action !== 'comment' && action !== 'save' && !(action === 'report' && body.comment))
    fail(400, '目录站点仅支持收藏、评论和评论举报。')
  let work
  if (directory) {
    if (action === 'save' && body.on === false) {
      const saved = db
        .prepare("SELECT 1 FROM reactions WHERE user=? AND work=? AND kind='save'")
        .get(user.id, id)
      if (!saved) work = directoryWork(db, id, false)
    } else {
      work = directoryWork(db, id, action === 'comment' || (action === 'save' && body.on === true))
    }
  } else {
    work = publicWork(db, id)
  }
  if (action === 'open') {
    db.prepare(
      `INSERT INTO visits(work,day,opens) VALUES(?,?,1)
      ON CONFLICT(work,day) DO UPDATE SET opens=opens+1`
    ).run(id, Math.floor(Date.now() / DAY))
    return { ok: true }
  }
  if (action === 'like' || action === 'save') {
    if (typeof body.on !== 'boolean') fail(400, '请选择操作。')
    if (body.on)
      db.prepare('INSERT OR IGNORE INTO reactions(user,work,kind,at) VALUES (?,?,?,?)').run(
        user.id,
        id,
        action,
        Date.now()
      )
    else db.prepare('DELETE FROM reactions WHERE user=? AND work=? AND kind=?').run(user.id, id, action)
    return preferences(db, user)
  }
  const target = body.comment == null ? null : positiveId(body.comment)
  if (
    target &&
    !db.prepare("SELECT id FROM comments WHERE id=? AND work=? AND status='active'").get(target, id)
  ) {
    fail(409, '这条评论已不可用。')
  }
  if (action === 'comment') {
    if (db.prepare("SELECT COUNT(*) n FROM comments WHERE user=? AND status='pending'").get(user.id).n >= 12) {
      fail(429, '有较多评论等待审核，请稍后再试。')
    }
    const text = input(body.text, '评论', 500)
    const created = db
      .prepare(
        `INSERT INTO comments(user,work,body,at,status,parent)
      VALUES(?,?,?,?,'pending',?)`
      )
      .run(user.id, id, text, Date.now(), target)
    return { id: created.lastInsertRowid }
  }
  if (action === 'report') {
    if (
      db
        .prepare('SELECT id FROM reports WHERE user=? AND work=? AND comment IS ? AND resolution IS NULL')
        .get(user.id, id, target)
    )
      fail(409, '已有同一对象的反馈待处理。')
    const result = db
      .prepare('INSERT INTO reports(user,work,comment,at,note) VALUES(?,?,?,?,?)')
      .run(user.id, id, target, Date.now(), input(body.text, '反馈原因', 300))
    if (!target && work.kind !== 'lab')
      db.prepare('UPDATE works SET next_check=min(next_check,?) WHERE id=?').run(
        Math.max(Date.now(), work.checked + 3600000),
        id
      )
    return { id: result.lastInsertRowid }
  }
  fail(404, '操作不存在。')
}

export function discussion(db, user, work, before) {
  if (work.startsWith('dir-')) directoryWork(db, work)
  else publicWork(db, work)
  const rows = db
    .prepare(
      `SELECT c.id,c.at,c.body,c.parent,c.status,u.name,CASE WHEN u.state='active' THEN u.id END AS userId,
    g.login AS github,c.user=?
    AS mine,CASE WHEN p.status='active' THEN pu.name END AS replyTo FROM comments c JOIN users u ON u.id=c.user
    LEFT JOIN github_profiles g ON g.user=u.id AND u.state='active'
    LEFT JOIN comments p ON c.parent=p.id LEFT JOIN users pu ON pu.id=p.user
    WHERE c.work=? AND c.id<? AND (c.status='active' OR (c.user=? AND c.status='pending'))
    ORDER BY c.id DESC LIMIT 31`
    )
    .all(user?.id ?? null, work, before, user?.id ?? null)
  return { comments: rows.slice(0, 30), more: rows.length > 30 }
}

export function removeComment(db, user, id) {
  const result = db
    .prepare(
      `UPDATE comments SET body='',status='deleted',reason=NULL
    WHERE id=? AND user=? AND status!='deleted'`
    )
    .run(positiveId(id), user.id)
  if (!result.changes) fail(404, '评论不可用。')
  return { ok: true }
}

export function moderation(db, user) {
  reviewer(user)
  const works = reviewQueue(db, user)
  const comments = db
    .prepare(
      `SELECT c.id,c.at,c.body,c.work,u.name,u.id=? AS self,
    json_extract(w.data,'$.name') AS title,p.body AS reply FROM comments c JOIN users u ON u.id=c.user
    JOIN works w ON w.id=c.work LEFT JOIN comments p ON p.id=c.parent AND p.status='active'
    WHERE c.status='pending' ORDER BY c.id LIMIT 100`
    )
    .all(user.id)
  const reports = db
    .prepare(
      `SELECT r.id,r.at,r.note,r.work,r.comment,c.body,c.status,
    (r.user=? OR coalesce(c.user,w.owner,0)=?) AS self,
    json_extract(w.data,'$.name') AS title,coalesce(json_extract(w.data,'$.directoryUrl'),w.url) AS url
    FROM reports r JOIN works w ON w.id=r.work
    LEFT JOIN comments c ON r.comment=c.id WHERE r.resolution IS NULL ORDER BY r.id LIMIT 100`
    )
    .all(user.id, user.id)
  const claims = db
    .prepare(
      `SELECT c.work,c.user,c.proved,c.expires,u.name,w.url,json_extract(w.data,'$.name') AS title
    FROM claims c JOIN users u ON u.id=c.user JOIN works w ON c.work=w.id
    WHERE c.proved IS NOT NULL AND c.expires>? AND w.status IN ('active','paused') AND u.state='active'`
    )
    .all(Date.now())
  const nominations = db
    .prepare(
      `SELECT id,url,title,pitch,campus_hint AS campusHint,submitted_at AS submittedAt
    FROM nominations WHERE status='pending' ORDER BY id LIMIT 100`
    )
    .all()
  const profiles = db
    .prepare(
      `SELECT p.user AS userId,u.name,p.bio,p.pending_bio AS pendingBio,p.bio_updated AS updated,u.id=? AS self
    FROM creator_profiles p JOIN users u ON u.id=p.user
    WHERE p.pending_bio IS NOT NULL AND u.state='active'
    ORDER BY p.bio_updated,p.user LIMIT 100`
    )
    .all(user.id)
  const collections = db
    .prepare(
      `SELECT c.id,c.owner,u.name AS ownerName,c.kind,c.title,c.intro,c.visibility,c.updated,c.reviewed
    FROM collections c JOIN users u ON u.id=c.owner
    WHERE c.visibility='pending_public' AND u.state='active'
    ORDER BY c.updated,c.id LIMIT 100`
    )
    .all()
    .map((entry) => ({ ...formatCollection(db, entry), self: entry.owner === user.id }))
  const events = db
    .prepare(
      `SELECT e.at,e.action,e.target,e.detail,u.name,json_extract(w.data,'$.name') AS title
    FROM events e LEFT JOIN users u ON u.id=e.actor LEFT JOIN works w ON w.id=e.target
    ORDER BY e.id DESC LIMIT 50`
    )
    .all()
  return {
    works,
    comments,
    reports,
    claims,
    nominations,
    profiles,
    collections,
    events,
    maintenance: Object.fromEntries(
      db
        .prepare('SELECT * FROM maintenance')
        .all()
        .map((r) => [r.key, r.value])
    ),
  }
}

export function resolveReport(db, user, body) {
  reviewer(user)
  const report = db.prepare('SELECT * FROM reports WHERE id=? AND resolution IS NULL').get(positiveId(body.id))
  if (!report) fail(409, '已经处理过此反馈。')
  const note = input(body.note, '处理结果', 240)
  const subject = report.comment
    ? db.prepare('SELECT user FROM comments WHERE id=?').get(report.comment).user
    : db.prepare('SELECT owner FROM works WHERE id=?').get(report.work).owner
  if (report.user === user.id || subject === user.id) fail(403, '请由其他审核员处理涉及本人的反馈。')
  if (body.hide === true && report.comment) {
    moderateComment(db, user, { id: report.comment, approve: false, note })
  }
  db.prepare('UPDATE reports SET resolution=? WHERE id=?').run(note, report.id)
  logEvent(db, user.id, '处理反馈', report.work, '#' + report.id)
  notify(db, report.user, '反馈已处理。' + note, report.work)
  return { ok: true }
}

export function moderateComment(db, user, body) {
  reviewer(user)
  const comment = db.prepare('SELECT * FROM comments WHERE id=?').get(positiveId(body.id))
  const approve = body.approve === true
  if (
    !comment ||
    !['pending', 'active'].includes(comment.status) ||
    (approve && comment.status !== 'pending')
  ) {
    fail(409, '这条评论已处理。')
  }
  if (comment.user === user.id) fail(403, '请由其他审核员处理本人评论。')
  const note = approve ? '' : input(body.note, '处理理由', 240)
  const work = approve
    ? comment.work.startsWith('dir-') ? directoryWork(db, comment.work) : publicWork(db, comment.work)
    : db.prepare('SELECT * FROM works WHERE id=?').get(comment.work)
  const title = '《' + JSON.parse(work.data).name + '》'
  db.prepare('UPDATE comments SET status=?,reason=? WHERE id=?').run(
    approve ? 'active' : 'hidden',
    note,
    comment.id
  )
  notify(db, comment.user, title + (approve ? '评论已发布。' : '评论未展示。' + note), comment.work)
  if (approve) {
    const target =
      comment.parent &&
      db.prepare("SELECT user FROM comments WHERE id=? AND status='active'").get(comment.parent)
    for (const recipient of new Set([target?.user, work.owner])) {
      if (recipient && recipient !== comment.user) notify(db, recipient, title + '有新留言。', comment.work)
    }
  }
  logEvent(db, user.id, approve ? '发布评论' : '隐藏评论', comment.work, '#' + comment.id)
  return { ok: true }
}

export function manage(db, user, action, body) {
  admin(user)
  if (action === 'invite') return issueInvite(db, user)
  if (action === 'revoke') {
    const id = input(body.id, '编号', 40)
    const result = db
      .prepare(
        `UPDATE invites SET revoked=1 WHERE id=? AND role='member'
      AND used_by IS NULL AND revoked=0`
      )
      .run(id)
    if (!result.changes) fail(409, '邀请已失效。')
    logEvent(db, user.id, '撤销邀请', id)
    return { ok: true }
  }
  if (action === 'access') return setAccess(db, input(body.name, '用户名', 24), body.action, user)
  const users = db
    .prepare("SELECT name,role,state,created FROM users WHERE state!='deleted' ORDER BY id DESC")
    .all()
  const invites = db
    .prepare(
      `SELECT id,expires FROM invites WHERE role='member' AND used_by IS NULL
    AND revoked=0 AND expires>? ORDER BY expires DESC`
    )
    .all(Date.now())
  return { users, invites }
}
