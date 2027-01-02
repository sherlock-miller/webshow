import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { fixture, example, approve, temp } from './live-helper.mjs'
import { issueInvite, setAccess } from '../live/auth.mjs'
import { openDB, DAY } from '../live/db.mjs'
import { runAdmin } from '../live/admin.mjs'
import { createChecks } from '../live/checks.mjs'

test('正式服务 · 邀请码只用一次，登录和授权变动使旧凭据失效', async (t) => {
  const { db, client, account } = await fixture(t)
  const guest = client()
  for (const path of ['studio', 'review', 'manage', 'notices']) await guest(path, undefined, 401)
  const admin = await account('管理员', 'admin')
  const { code } = await admin('manage/invite', {})
  const signup = { name: 'user1', code, accept: true, password: crypto.randomUUID(), role: 'admin' }

  const a = client(),
    b = client()
  const one = await a('auth/register', signup)
  assert.equal(one.user.role, 'member')
  await b('auth/register', { ...signup, name: 'user2' }, 400)
  await a('review', undefined, 403)
  await a('manage/invite', {}, 403)
  await a('works/orbit/save', { on: true }, 403, { 'X-Webshow-CSRF': '' })
  await a('works/orbit/save', { on: true }, 403, { Origin: 'https://elsewhere.invalid' })
  const { id } = await admin('manage/invite', {})
  await admin('manage/revoke', { id })
  assert(!JSON.stringify(await admin('manage')).includes(code))
  await admin('manage/access', { name: 'user1', action: 'reviewer' })
  assert.equal((await a('session')).user, null)
  await a('auth/login', { name: 'user1', password: signup.password })
  await a('review')
  await a('manage', undefined, 403)
  await admin('manage/access', { name: 'user1', action: 'disable' })
  await a('review', undefined, 401)
  await a('auth/login', { name: 'user1', password: signup.password }, 401)
  assert.throws(() => setAccess(db, '管理员', 'member'))
})

test('正式服务 · 同一邀请码并发注册只成功一次，找回后原会话与恢复码失效', async (t) => {
  const { db, origin, client } = await fixture(t)
  const { code } = issueInvite(db, null)
  const password = crypto.randomUUID()
  const results = await Promise.all(
    ['new1', 'new2'].map(async (name) => {
      const r = await fetch(origin + '/api/auth/register', {
        method: 'POST',
        headers: { Origin: origin, 'X-Webshow': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, code, password, accept: true }),
      })
      return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie') }
    })
  )
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  const winner = results.find((r) => r.status === 200)
  assert.match(winner.cookie, /HttpOnly/)
  const recover = {
    name: winner.data.user.name,
    code: winner.data.recovery,
    newPassword: crypto.randomUUID(),
  }
  const c = client()
  const rotated = await c('auth/recover', recover)
  assert.notEqual(rotated.recovery, recover.code)
  await client()('auth/recover', recover, 401)
  await client()('studio', undefined, 401, { Cookie: winner.cookie.split(';')[0] })
  await c('auth/delete', { password: recover.newPassword })
  await c('studio', undefined, 401)
})

test('正式服务 · 作者、读者、审核员隔离，旧审核不能覆盖新稿，认领绑定页面和单一发布凭据', async (t) => {
  const jobs = []
  const { account, client } = await fixture(t, {
    probe: async (job) => {
      jobs.push(job)
      return { ok: true }
    },
  })
  const reader = await account('读者')
  const a = await account('作者', 'reviewer')
  const r = await account('审核', 'reviewer')
  const guest = client()
  const { id } = await a('studio', example)
  const route = 'works/' + id + '/'
  const visible = async () => (await guest('feed')).sites.some((s) => s.id === id)
  assert.equal(await visible(), false)
  const initial = (await a('studio')).items[0]
  assert.equal((await reader('studio')).items.length, 0)
  await reader(route + 'withdraw', initial, 404)
  await reader(route + 'review', { ...initial, ...approve }, 403)
  await a(route + 'review', { ...initial, ...approve }, 403)
  await a(route + 'challenge', {}, 409)
  await r(route + 'review', { ...initial, ...approve, functional: false }, 400)
  await r(route + 'review', { ...initial, decision: 'changes', note: '请补充说明' })
  await a(route + 'edit', { ...(await a('studio')).items[0], description: '已经修改', consent: true })
  await r(route + 'review', { ...initial, ...approve }, 409)
  await r(route + 'review', { ...(await a('studio')).items[0], ...approve })
  assert.equal(await visible(), true)
  const row = (await a('studio')).items[0]
  await a(route + 'release', { ...row, release: 'v1', note: '优化' }, 403)
  const { proof } = await a(route + 'challenge', {})
  await a(route + 'verify', {})
  assert.deepEqual(jobs, [{ url: example.url + 'webshow-verification.txt', proof }])
  assert(!JSON.stringify(await guest('feed')).includes(proof))
  await a(route + 'hook', { ...row, enable: true }, 409)
  const verified = (await a('studio')).items[0]
  const { key } = await a(route + 'hook', { ...verified, enable: true })
  await a(route + 'hook', { ...verified, enable: true }, 409)
  const hook = (status = 200) => fetchHook(id, key, status)
  async function fetchHook(work, key, status) {
    const origin = (await guest('session')).origin
    const result = await fetch(origin + '/api/hooks/' + work, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify({ release: 'v2', note: '修改' }),
    })
    assert.equal(result.status, status)
    return result.json()
  }
  await hook()
  assert((await hook()).duplicate)
  assert.equal(await visible(), false)
  const pending = (await a('studio')).items[0]
  await a(route + 'hook', { ...pending, enable: true }, 409)
  await a(route + 'hook', { ...pending, enable: false })
  await hook(401)
  assert.equal((await a('studio')).items[0].hookUntil, null)
  await r(route + 'review', { ...pending, ...approve }, 409)
  await r(route + 'review', { ...(await a('studio')).items[0], ...approve })
  const second = await a(route + 'hook', { ...(await a('studio')).items[0], enable: true })
  await a(route + 'withdraw', (await a('studio')).items[0])
  assert.equal(await visible(), false)
  await fetchHook(id, second.key, 401)
})

test('正式服务 · 投稿公开确认，按天汇总的点击只对维护人展示，撤回后停止计数', async (t) => {
  const { db, account, client } = await fixture(t)
  const author = await account('投稿人')
  const editor = await account('值班审核', 'admin')
  const guest = client()
  await author('studio', { ...example, consent: false }, 400)
  assert.equal((await author('studio')).items.length, 0)
  const { id } = await author('studio', example)
  const route = 'works/' + id + '/'
  const item = async () => (await author('studio')).items[0]
  await guest(route + 'open', {}, 404)
  await editor(route + 'review', { ...(await item()), ...approve })
  await guest(route + 'open', {})
  await guest(route + 'open', {})
  const { today } = await item()
  const insert = db.prepare('INSERT INTO visits(work,day,opens) VALUES (?,?,?)')
  insert.run(id, today - 29, 3)
  insert.run(id, today - 30, 6)
  const summary = await item()
  assert.equal(summary.opens, 5)
  assert.equal(summary.daily.length, 30)
  assert.equal(summary.daily[0], 2)
  assert.equal(summary.daily[29], 3)
  const visible = (await guest('feed')).sites.find((s) => s.id === id)
  assert.equal(visible.daily, undefined)
  assert.equal(visible.opens, undefined)
  assert.equal((await editor('studio')).items.length, 0)
  await author(route + 'withdraw', summary)
  await guest(route + 'open', {}, 404)
  assert.equal((await item()).opens, 5)
})

test('正式服务 · 留言先审后发，反馈处理、收藏和点赞去重', async (t) => {
  const { account, client } = await fixture(t)
  const author = await account('阿星')
  const review = await account('评论审核员', 'reviewer')
  const guest = client()
  const path = 'works/orbit/'
  await author(path + 'save', { on: true })
  await author(path + 'like', { on: true })
  await author(path + 'like', { on: true })
  assert.equal((await guest('feed')).sites.find((s) => s.id === 'orbit').likes, 1)
  assert.deepEqual((await author('session')).saves, ['orbit'])
  const { id } = await author(path + 'comment', { text: '测试留言' })
  assert.equal((await guest(path + 'comments')).comments.length, 0)
  assert.equal((await author(path + 'comments')).comments.length, 1)
  await review('review/comment', { id, approve: true })
  assert.equal((await guest(path + 'comments')).comments.length, 1)
  const report = await author(path + 'report', { text: '测试反馈', comment: id })
  await review('review/report', { ...report, note: '已处理', hide: true })
  assert.equal((await guest(path + 'comments')).comments.length, 0)
  assert.equal((await review('review')).reports.length, 0)
  assert((await author('session')).unread > 0)
})

test('正式服务 · 断连累计暂停、复检待人工恢复、过期停推与跨版本丢弃', async (t) => {
  const { db, client, account } = await fixture(t)
  const review = await account('编辑', 'reviewer')
  const guest = client()
  const work = () => db.prepare("SELECT * FROM works WHERE kind!='lab'").get()
  const id = work().id
  let now = Date.now()
  let result = { ok: false, reason: '暂时不可达' }
  const checks = createChecks(db, { now: () => now, probe: async () => result })
  for (let index = 1; index <= 3; index++) {
    now += 3600000
    await checks.check(id)
    assert.equal(work().status, index === 3 ? 'paused' : 'active')
  }
  now += 3600000
  result = { ok: true, reason: '恢复可达', digest: 'a' }
  await checks.check(id)
  assert.equal(work().status, 'paused')
  await review('works/' + id + '/review', { ...(await review('review')).works[0], ...approve })
  assert.equal(work().status, 'active')
  const slow = createChecks(db, {
    probe: async () => {
      db.prepare('UPDATE works SET rev=rev+1 WHERE id=?').run(id)
      return { ok: false, blocked: true, reason: '故障' }
    },
  })
  await slow.check(id)
  assert.equal(work().status, 'active')
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(Date.now() - 91 * DAY, id)
  assert(!(await guest('feed')).sites.some((s) => s.id === id))
  await checks.tick()
  assert.equal(work().status, 'paused')
})

test('正式服务 · 热备份可在新目录恢复，撤销会话和未用邀请，不覆盖旧库', async (t) => {
  const dest = temp(t)
  const { account, dir } = await fixture(t)
  const a = await account('测试管理', 'admin')
  await a('manage/invite', {})
  await a('works/lights/save', { on: true })
  const { backup } = await runAdmin(['backup', dest], dir)
  const target = join(dest, 'recovered')
  await runAdmin(['restore', backup, target], dir)
  await assert.rejects(runAdmin(['restore', backup, dir], dir))
  const fresh = openDB(target)
  try {
    assert.equal(fresh.prepare('SELECT count(*) n FROM sessions').get().n, 0)
    assert.equal(fresh.prepare('SELECT count(*) n FROM reactions').get().n, 1)
    assert.equal(fresh.prepare('SELECT count(*) n FROM invites WHERE revoked=0').get().n, 0)
  } finally {
    fresh.close()
  }
})

test('正式服务 · 创作者首次过审自动获赠 3 枚同行邀请配额，不重复叠加且仅能注册普通会员', async (t) => {
  const { db, account, client } = await fixture(t)
  const creator = await account('创作者甲')
  const editor = await account('审稿员乙', 'reviewer')
  const guest = client()

  // 普通新会员初始配额为 0，调用 /api/invites/member 返回 403
  const initialSession = await creator('session')
  assert.equal(initialSession.profile.inviteQuota, 0)
  await creator('invites/member', {}, 403)

  // 自荐作品首次过审后自动获得 3 枚配额
  const { id: firstId } = await creator('studio', example)
  const firstWork = (await creator('studio')).items.find((w) => w.id === firstId)
  await editor('works/' + firstId + '/review', { ...firstWork, ...approve })
  assert.equal((await creator('session')).profile.inviteQuota, 3)

  // 第二件自荐作品过审不重复叠加
  const second = { ...example, name: '波的干涉', url: 'https://lab.school.edu.cn/science/wave/' }
  const { id: secondId } = await creator('studio', second)
  const secondWork = (await creator('studio')).items.find((w) => w.id === secondId)
  await editor('works/' + secondId + '/review', { ...secondWork, ...approve })
  assert.equal((await creator('session')).profile.inviteQuota, 3)

  // 签发一枚同行邀请码后配额递减至 2，且可成功注册新普通会员、不可提权为管理员
  const issued = await creator('invites/member', {})
  assert.equal(issued.remaining, 2)
  assert.equal((await creator('session')).profile.inviteQuota, 2)
  assert.ok(issued.code && issued.id && issued.expires > Date.now())

  const newcomer = client()
  const registered = await newcomer('auth/register', {
    name: '受邀新人',
    code: issued.code,
    accept: true,
    password: crypto.randomUUID(),
    role: 'admin',
  })
  assert.equal(registered.user.role, 'member')
  await newcomer('manage', undefined, 403)
  await newcomer('review', undefined, 403)

  // 验证通过目录认领（verified_until > now）也可自动补授 3 枚配额，且注销账号会清理 creator_profiles
  const claimer = await account('认领作者丙')
  assert.equal((await claimer('session')).profile.inviteQuota, 0)
  const existingWork = db.prepare("SELECT id FROM works WHERE kind!='lab' AND owner IS NULL LIMIT 1").get()
  db.prepare("UPDATE works SET owner=?,kind='author',verified_until=? WHERE id=?").run(
    claimer.user.id,
    Date.now() + 30 * DAY,
    existingWork.id
  )
  assert.equal((await claimer('session')).profile.inviteQuota, 3)
  assert.equal(
    db.prepare('SELECT count(*) n FROM creator_profiles WHERE user=?').get(claimer.user.id).n,
    1
  )
  await claimer('auth/delete', { password: claimer.password })
  assert.equal(
    db.prepare('SELECT count(*) n FROM creator_profiles WHERE user=?').get(claimer.user.id).n,
    0
  )
  await guest('users/' + encodeURIComponent('认领作者丙'), undefined, 404)
})

test('正式服务 · 创作者资料公开主页、简介先审后发、禁止自审与清空立即生效', async (t) => {
  const { account, client } = await fixture(t)
  const creator = await account('纸刊作者', 'reviewer')
  const peer = await account('同行审核', 'reviewer')
  const guest = client()

  // 先过审一件作品以便测试代表作绑定与主页作品列表
  const { id: workId } = await creator('studio', example)
  const workItem = (await creator('studio')).items[0]
  await peer('works/' + workId + '/review', { ...workItem, ...approve })

  // 提交新简介、高校标签与代表作；未过审前游客不可见 pendingBio，本人可见
  const updated = await creator('profile', {
    bio: '喜欢做物理交互实验与纸质排版。',
    campus: 'zju',
    featuredWork: workId,
  })
  assert.equal(updated.bio, '')
  assert.equal(updated.pendingBio, '喜欢做物理交互实验与纸质排版。')
  assert.equal(updated.campus, 'zju')
  assert.equal(updated.featuredWork, workId)

  const guestView1 = await guest('users/' + encodeURIComponent('纸刊作者'))
  assert.equal(guestView1.name, '纸刊作者')
  assert.equal(guestView1.bio, '')
  assert.equal(guestView1.pendingBio, undefined)
  assert.equal(guestView1.inviteQuota, undefined)
  assert.equal(guestView1.campus, 'zju')
  assert.equal(guestView1.featuredWork, workId)
  assert.equal(guestView1.works.length, 1)
  assert.equal(guestView1.works[0].id, workId)

  const selfView1 = await creator('users/' + encodeURIComponent('纸刊作者'))
  assert.equal(selfView1.pendingBio, '喜欢做物理交互实验与纸质排版。')
  assert.equal(selfView1.inviteQuota, 3)

  // 非本人拥有的作品不能设为代表作
  await creator('profile', { featuredWork: 'orbit' }, 400)

  // 审核台包含待审简介，本人不能自审（403）
  const queue = await peer('review')
  assert.ok(queue.profiles.some((p) => p.userId === creator.user.id && p.pendingBio === '喜欢做物理交互实验与纸质排版。'))
  await creator('review/profiles/' + creator.user.id, { decision: 'approve' }, 403)

  // 另一名审核员通过后公开可见
  await peer('review/profiles/' + creator.user.id, { decision: 'approve' })
  const guestView2 = await guest('users/' + encodeURIComponent('纸刊作者'))
  assert.equal(guestView2.bio, '喜欢做物理交互实验与纸质排版。')
  assert.equal((await creator('session')).profile.pendingBio, null)

  // 提交修改并被退回时保留原过审简介、清空 pendingBio
  await creator('profile', { bio: '待退回的新简介文案' })
  await peer('review/profiles/' + creator.user.id, { decision: 'reject', reason: '请补充具体方向' })
  const guestView3 = await guest('users/' + encodeURIComponent('纸刊作者'))
  assert.equal(guestView3.bio, '喜欢做物理交互实验与纸质排版。')
  assert.equal((await creator('session')).profile.pendingBio, null)

  // 清空简介立即生效
  await creator('profile', { bio: '' })
  const guestView4 = await guest('users/' + encodeURIComponent('纸刊作者'))
  assert.equal(guestView4.bio, '')
})
