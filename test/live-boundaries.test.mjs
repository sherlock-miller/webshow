import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixture, example, approve, temp } from './live-helper.mjs'
import {
  externalURL,
  publicAddress,
  verificationURL,
  verificationCandidates,
  inspectResponse,
  probe,
} from '../live/probe.mjs'
import { isolatedProbe, createChecks, warnExpiringReviews, REVIEW_LIFE } from '../live/checks.mjs'
import { configFromEnv } from '../live/server.mjs'
import { limiter } from '../live/api.mjs'
import { sessionCookie } from '../live/auth.mjs'
import { DAY } from '../live/db.mjs'
import { runAdmin } from '../live/admin.mjs'

test('上线配置 · 明确的 HTTPS 来源、回环限制、Cookie 与限流窗口', () => {
  assert.throws(() => configFromEnv({}))
  assert.throws(() => configFromEnv({ NODE_ENV: 'production' }, true))
  for (const host of ['http://local.invalid', 'https://host.invalid/path', 'https://a:b@host.invalid']) {
    assert.throws(() => configFromEnv({ WEBSHOW_LIVE_ORIGIN: host, WEBSHOW_CONTACT: 'support' }))
  }
  const secure = sessionCookie(true, 'secret')
  assert.match(secure, /^__Host-webshow=/)
  for (const s of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Secure']) assert(secure.includes(s))
  assert(!secure.includes('Domain='))
  let now = 1000
  const count = limiter(() => now)
  count('test', 1, 100)
  assert.throws(() => count('test', 1, 100), { status: 429 })
  now += 101
  count('test', 1, 100)
})

test('外站范围 · 限制目标与响应，目录验证精确匹配，不把跳转当通过', async () => {
  for (const host of [
    '127.0.0.1',
    '100.64.1.1',
    '169.254.169.254',
    '10.0.3.4',
    '192.168.0.17',
    '192.0.2.3',
    '172.16.1.2',
    '168.63.129.16',
    '224.0.0.1',
    '::1',
    '0.0.0.0',
    '::ffff:127.0.0.1',
  ]) {
    assert.equal(publicAddress(host), false)
  }
  for (const url of [
    'http://website.org',
    'file:///index.html',
    'https://127.0.0.1/',
    'https://example.org/',
    'https://app.internal/',
    'https://site.edu.cn:2080',
    'https://site.edu.cn/?token=1',
    'https://site.edu.cn/#password=1',
    'https://a:b@site.edu.cn',
    'https://site.edu.cn/demo%2fprivate',
  ]) {
    assert.equal(externalURL(url), null)
  }
  assert.equal(
    verificationURL(example.url + 'index.html?a=1#key'),
    example.url + 'webshow-verification.txt'
  )
  assert.equal(externalURL('https://SITE.EDU.CN:443/a').href, 'https://site.edu.cn/a')
  const proof = 'webshow-123'
  assert(inspectResponse({ code: 200, body: proof + '\n', type: 'text/plain' }, { proof }).ok)
  assert(!inspectResponse({ code: 200, body: proof, type: 'text/html' }, { proof }).ok)
  assert(!inspectResponse({ code: 302, body: proof, type: 'text/plain' }, { proof }).ok)
  assert(!inspectResponse({ code: 200, body: '<script>abc</script>' }, { assertion: 'abc' }).ok)
  assert(inspectResponse({ code: 200, body: '<b>HELLO</b> World' }, { assertion: 'HELLO World' }).ok)
  assert.equal((await isolatedProbe({ url: 'invalid' })).blocked, true)
  assert.deepEqual(verificationCandidates('https://example-author.org/'), [
    'https://example-author.org/webshow-verification.txt',
    'https://example-author.org/.well-known/webshow.txt',
  ])
  assert.deepEqual(verificationCandidates('https://example-author.org/index.html?a=1#h'), [
    'https://example-author.org/webshow-verification.txt',
    'https://example-author.org/.well-known/webshow.txt',
  ])
  assert.deepEqual(verificationCandidates('https://pages.edu.cn/lab-a/index.html'), [
    'https://pages.edu.cn/lab-a/webshow-verification.txt',
  ])
  assert.deepEqual(verificationCandidates('https://pages.edu.cn/lab-a/'), [
    'https://pages.edu.cn/lab-a/webshow-verification.txt',
  ])
  assert.equal(
    (await probe({ url: 'https://pages.edu.cn/lab-a/.well-known/webshow.txt', proof })).blocked,
    true
  )
  assert.equal(
    (await probe({ url: 'https://example-author.org/.well-known/webshow.txt?a=1', proof })).blocked,
    true
  )
  assert.equal((await probe({ url: 'https://example-author.org/other.txt', proof })).blocked, true)
})

test('目录认领双通道 · 根层级支持 .well-known/webshow.txt，子目录严禁越权且拒绝跳转与非纯文本', async (t) => {
  const probed = []
  const responses = new Map()
  const { account } = await fixture(t, {
    probe: async (job) => {
      probed.push(job.url)
      const res = responses.get(job.url)
      return inspectResponse(res ?? { code: 404, type: 'text/plain', body: '' }, job)
    },
  })
  const author = await account('根域作者')
  const staff = await account('认领审校', 'admin')

  // 1. 根域名入口 / 可经 /.well-known/webshow.txt 完成认领；301/302 与 text/html 均拒绝
  const rootSite = await author('studio', { ...example, url: 'https://example-author.org/' })
  const rootBase = 'works/' + rootSite.id + '/'
  await staff(rootBase + 'review', { ...(await author('studio')).items[0], ...approve })
  const rootChallenge = await author(rootBase + 'challenge', {})
  assert.equal(rootChallenge.url, 'https://example-author.org/webshow-verification.txt')
  assert.deepEqual(rootChallenge.urls, [
    'https://example-author.org/webshow-verification.txt',
    'https://example-author.org/.well-known/webshow.txt',
  ])

  responses.set('https://example-author.org/.well-known/webshow.txt', {
    code: 302,
    type: 'text/plain',
    body: rootChallenge.proof,
  })
  await author(rootBase + 'verify', {}, 422)

  responses.set('https://example-author.org/.well-known/webshow.txt', {
    code: 200,
    type: 'text/html',
    body: rootChallenge.proof,
  })
  await author(rootBase + 'verify', {}, 422)

  responses.set('https://example-author.org/.well-known/webshow.txt', {
    code: 200,
    type: 'text/plain',
    body: rootChallenge.proof + '\n',
  })
  assert.equal((await author(rootBase + 'verify', {})).granted, true)

  // 2. 根域名单文件入口 /index.html 同样支持 /.well-known/webshow.txt
  const indexSite = await author('studio', {
    ...example,
    name: '根页索引',
    url: 'https://index-author.org/index.html',
  })
  const indexBase = 'works/' + indexSite.id + '/'
  const indexItem = (await author('studio')).items.find((item) => item.id === indexSite.id)
  await staff(indexBase + 'review', { ...indexItem, ...approve })
  const indexChallenge = await author(indexBase + 'challenge', {})
  assert.deepEqual(indexChallenge.urls, [
    'https://index-author.org/webshow-verification.txt',
    'https://index-author.org/.well-known/webshow.txt',
  ])
  responses.set('https://index-author.org/.well-known/webshow.txt', {
    code: 200,
    type: 'text/plain',
    body: indexChallenge.proof,
  })
  assert.equal((await author(indexBase + 'verify', {})).granted, true)

  // 3. 子目录作品严禁使用根域名 /.well-known/webshow.txt 越权认领
  const subSite = await author('studio', {
    ...example,
    name: '子目录实验',
    url: 'https://pages.edu.cn/lab-a/index.html',
  })
  const subBase = 'works/' + subSite.id + '/'
  const subItem = (await author('studio')).items.find((item) => item.id === subSite.id)
  await staff(subBase + 'review', { ...subItem, ...approve })
  const subChallenge = await author(subBase + 'challenge', {})
  assert.deepEqual(subChallenge.urls, ['https://pages.edu.cn/lab-a/webshow-verification.txt'])

  probed.length = 0
  responses.set('https://pages.edu.cn/.well-known/webshow.txt', {
    code: 200,
    type: 'text/plain',
    body: subChallenge.proof,
  })
  await author(subBase + 'verify', {}, 422)
  assert.deepEqual(probed, ['https://pages.edu.cn/lab-a/webshow-verification.txt'])

  responses.set('https://pages.edu.cn/lab-a/webshow-verification.txt', {
    code: 200,
    type: 'text/plain',
    body: subChallenge.proof,
  })
  assert.equal((await author(subBase + 'verify', {})).granted, true)
})

test('正式服务 · 时间回退时阻止会话和分发，校时后恢复', async (t) => {
  const { db, client, app, origin, dir } = await fixture(t)
  const guest = client()
  db.prepare("INSERT INTO maintenance VALUES('tick',?)").run(Date.now() + DAY)
  await guest('feed', undefined, 503)
  assert.equal((await fetch(origin + '/readyz')).status, 503)
  await assert.rejects(app.checks.tick(), { status: 503 })
  await assert.rejects(runAdmin(['bootstrap'], dir), { status: 503 })
  await assert.rejects(runAdmin(['backup', dir], dir), { status: 503 })
  assert.equal((await runAdmin(['status'], dir)).integrity, 'ok')
  db.prepare("UPDATE maintenance SET value=? WHERE key='tick'").run(Date.now())
  await guest('feed')
})

test('正式服务 · 断开的检查通道不计为网站故障，任务失败不污染审核记录', async (t) => {
  const { db } = await fixture(t)
  let called = 0
  const now = Date.now()
  const get = () => db.prepare("SELECT id,status,failures FROM works WHERE kind!='lab'").get()
  const work = get()
  const checks = createChecks(db, {
    now: () => now,
    connected: () => false,
    probe: async () => {
      called++
    },
  })
  await checks.tick()
  assert.equal(called, 0)
  const down = createChecks(db, {
    probe: async () => {
      throw new Error('unavailable')
    },
  })
  await assert.rejects(down.check(work.id), { status: 503 })
  assert.deepEqual(get(), work)
})

test('正式服务 · 接管他人推荐需核验证明并独立批准，旧申请不能替代新证明', async (t) => {
  let verified = false
  const { account, db, client } = await fixture(t, {
    probe: async () => ({ ok: verified, reason: '核验结果' }),
  })
  const reader = await account('小明')
  const author = await account('张三', 'reviewer')
  const staff = await account('站点运营', 'admin')
  const { id } = await reader('studio', { ...example, role: 'reader' })
  const base = 'works/' + id + '/'
  await staff(base + 'review', { ...(await reader('studio')).items[0], ...approve })
  const data = await author(base + 'challenge', {})
  await author(base + 'verify', {}, 422)
  assert(!(await staff('review')).claims.length)
  verified = true
  assert.equal((await author(base + 'verify', {})).granted, false)
  const claim = (await staff('review')).claims[0]
  assert(!JSON.stringify(claim).includes(data.proof))
  await author('review/claim', { ...claim, approve: true }, 403)
  await staff('review/claim', { ...claim, proved: 1, approve: true }, 409)
  await staff('review/claim', { ...claim, approve: true })
  assert.equal((await reader('studio')).items.length, 0)
  assert.equal((await author('studio')).items[0].id, id)
  const report = await client()('feed')
  assert.equal(report.sites.find((s) => s.id === id).verified, true)
  const { id: feedback } = await reader(base + 'report', { text: '请核实条目' })
  await author('review/report', { id: feedback, note: '处理' }, 403)
  await staff('review/report', { id: feedback, note: '已核实' })
  db.prepare('UPDATE works SET verified_until=? WHERE id=?').run(Date.now() - 1, id)
  await author(base + 'hook', { enable: true }, 403)
})

test('正式服务 · 修正已失效的页面检查条件也不能跳过复检和人工恢复', async (t) => {
  let available = false
  const { app, account, db, client } = await fixture(t, {
    probe: async (job) => ({
      ok: available && job.assertion === '新标题',
      reason: '文字巡检',
    }),
  })
  const review = await account('检测员', 'admin')
  const guest = client()
  const row = async () => (await review('review')).works[0]
  const { id } = await row()
  const path = 'works/' + id + '/review'
  await review(path, { ...(await row()), ...approve, assertion: '旧标题' })
  for (let n = 0; n < 3; n++) await app.checks.check(id)
  assert.equal((await row()).status, 'paused')
  await review(path, { ...(await row()), decision: 'assertion', assertion: '新标题', note: '原站更新标题' })
  await review(path, { ...(await row()), ...approve }, 409)
  available = true
  await app.checks.check(id)
  assert(!(await guest('feed')).sites.some((site) => site.id === id))
  await review(path, { ...(await row()), ...approve })
  assert((await guest('feed')).sites.some((site) => site.id === id))
  assert.equal(db.prepare('SELECT assertion FROM works WHERE id=?').get(id).assertion, '新标题')
})

test('正式服务 · 操作必须来自本站，正式入口无演示发布和文件下载权限', async (t) => {
  const { client, origin } = await fixture(t)
  const guest = client()
  await guest('auth/login', {}, 403, { Origin: 'https://elsewhere.invalid' })
  await guest('auth/register', { name: 'abc' }, 415, { 'Content-Type': 'text/plain' })
  await guest('auth/login', { name: 'x'.repeat(18000) }, 413)
  for (const path of ['/Webshow.html', '/server.mjs', '/webshow.sqlite', '/live/admin.mjs']) {
    assert.equal((await fetch(origin + path)).status, 404)
  }
  await guest('demo/orbit/break', {}, 401)
  const res = await fetch(origin)
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  assert.equal((await fetch(origin, { headers: { 'If-None-Match': res.headers.get('etag') } })).status, 304)
})

test('运维状态 · status 输出健康巡检摘要、积压与告警并在备份后自动消除过期告警', async (t) => {
  const { db, dir, account } = await fixture(t)
  const backupDir = temp(t)
  const member = await account('巡检读者')
  const staff = await account('巡检管理', 'admin')
  const memberId = db.prepare('SELECT id FROM users WHERE name=?').get('巡检读者').id

  // 1 条待审投稿
  await member('studio', { ...example, name: '待审站点', url: 'https://pending.school.edu.cn/' })

  // 准备 2 条在架外站分别模拟临期（80 天前复核）与巡检异常/变动
  const extra = await member('studio', {
    ...example,
    name: '异常外站',
    url: 'https://failing.school.edu.cn/',
  })
  const extraItem = (await member('studio')).items.find((item) => item.id === extra.id)
  await staff('works/' + extra.id + '/review', { ...extraItem, ...approve })

  const activeWorks = db.prepare("SELECT id FROM works WHERE status='active' AND kind!='lab' ORDER BY id").all()
  assert(activeWorks.length >= 2)
  const expiringWorkId = activeWorks[0].id
  const failingWorkId = extra.id

  const now = Date.now()
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(now - 80 * DAY, expiringWorkId)
  db.prepare('UPDATE works SET failures=2,changed=1 WHERE id=?').run(failingWorkId)

  // 1 条待审评论、1 条未处理反馈、1 条待确认认领
  const secretComment = '待审评论隐私正文-SECRET'
  const secretReport = '反馈隐私详情-SECRET'
  const secretToken = 'webshow-claim-secret-token'
  db.prepare("INSERT INTO comments(user,work,body,at,status) VALUES(?,?,?,?,'pending')").run(
    memberId,
    expiringWorkId,
    secretComment,
    now
  )
  db.prepare('INSERT INTO reports(user,work,at,note) VALUES(?,?,?,?)').run(
    memberId,
    expiringWorkId,
    now,
    secretReport
  )
  db.prepare('INSERT INTO claims(work,user,token,expires,proved) VALUES(?,?,?,?,?)').run(
    expiringWorkId,
    memberId,
    secretToken,
    now + DAY,
    now - 1000
  )

  // 设置 40 小时前的过期备份时间戳与 15 分钟前的巡检心跳
  db.prepare("INSERT OR REPLACE INTO maintenance(key,value) VALUES('backup',?)").run(now - 40 * 3600000)
  db.prepare("INSERT OR REPLACE INTO maintenance(key,value) VALUES('tick',?)").run(now - 15 * 60000)

  const status = await runAdmin(['status'], dir)
  assert.equal(status.integrity, 'ok')
  assert.equal(typeof status.time, 'number')
  assert(Array.isArray(status.users) && status.users.length > 0)
  assert(Array.isArray(status.works) && status.works.length > 0)
  assert(Array.isArray(status.maintenance) && status.maintenance.length >= 2)

  assert.deepEqual(status.health.pending, {
    works: 1,
    comments: 1,
    reports: 1,
    claims: 1,
  })
  assert.equal(status.health.expiringSoon, 1)
  assert.equal(status.health.failingChecks, 1)
  assert.equal(status.health.changedWorks, 1)
  assert(status.health.backupAgeHours >= 39.9 && status.health.backupAgeHours <= 40.5)
  assert(status.health.tickAgeMinutes >= 14.9 && status.health.tickAgeMinutes <= 15.5)
  assert.deepEqual(status.health.alerts, [
    'BACKUP_STALE',
    'UNRESOLVED_REPORTS',
    'WORKS_EXPIRING_SOON',
    'CHECKS_FAILING',
  ])

  const serialized = JSON.stringify(status)
  for (const sensitive of [secretComment, secretReport, secretToken, '巡检读者', '巡检管理']) {
    assert(!serialized.includes(sensitive))
  }

  await runAdmin(['backup', backupDir], dir)
  const afterBackup = await runAdmin(['status'], dir)
  assert(!afterBackup.health.alerts.includes('BACKUP_STALE'))
  assert(afterBackup.health.backupAgeHours !== null && afterBackup.health.backupAgeHours < 1)
})

const TINY_WEBP = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64')

test('作品动态封面 · 路径穿越防护、WebP 严格校验、权限撤下与磁盘清理闭环', async (t) => {
  const { db, dir, origin, account, client } = await fixture(t)
  const workDir = temp(t)
  const validWebp = join(workDir, 'valid.webp')
  const fakeWebp = join(workDir, 'fake.webp')
  const hugeWebp = join(workDir, 'huge.webp')
  writeFileSync(validWebp, TINY_WEBP)
  writeFileSync(fakeWebp, Buffer.from('not-a-webp-image-file'))
  writeFileSync(hugeWebp, Buffer.concat([TINY_WEBP, Buffer.alloc(122881 - TINY_WEBP.length)]))

  const author = await account('封面作者')
  const reader = await account('普通读者')
  const staff = await account('封面审核', 'reviewer')
  const { id } = await author('studio', { ...example, url: 'https://cover.school.edu.cn/demo/' })
  const item = (await author('studio')).items[0]
  await staff('works/' + id + '/review', { ...item, ...approve })

  // 1. 路径穿越与非法后缀均拒绝（400/404）
  for (const badPath of [
    '/media/covers/works/../webshow.sqlite',
    '/media/covers/works/%2e%2e/webshow.sqlite',
    '/media/covers/works/..%2fwebshow.sqlite',
    '/media/covers/works/evil.js',
    '/media/covers/works/evil.svg',
    '/media/covers/works/curated-anagnoraxis-network-r1.png',
  ]) {
    const res = await fetch(origin + badPath)
    assert([400, 404].includes(res.status), `${badPath} -> ${res.status}`)
  }

  // 2. set-cover 拒绝伪造非 WebP 与超 120 KiB 文件
  await assert.rejects(runAdmin(['set-cover', id, 'og', fakeWebp], dir), /WebP/)
  await assert.rejects(runAdmin(['set-cover', id, 'og', hugeWebp], dir), /120 KiB/)
  await assert.rejects(runAdmin(['set-cover', id, 'invalid', validWebp], dir))

  // 3. set-cover 合法写入并在 feed 与 /media/covers/works/ 透出安全响应头
  const setRes = await runAdmin(['set-cover', id, 'og', validWebp, '#f5f2ea'], dir)
  const expectedFile = `${id}-r1.webp`
  assert.equal(setRes.cover.file, expectedFile)
  const diskFile = join(dir, 'covers', expectedFile)
  assert.equal(existsSync(diskFile), true)

  const feedBefore = await client()('feed')
  const workBefore = feedBefore.sites.find((s) => s.id === id)
  assert.equal(workBefore.cover.kind, 'og')
  assert.equal(workBefore.cover.url, '/media/covers/works/' + expectedFile)
  assert.equal(workBefore.cover.bg, '#f5f2ea')

  const imgRes = await fetch(origin + workBefore.cover.url)
  assert.equal(imgRes.status, 200)
  assert.equal(imgRes.headers.get('content-type'), 'image/webp')
  assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(imgRes.headers.get('cross-origin-resource-policy'), 'same-origin')
  assert.equal(imgRes.headers.get('x-frame-options'), 'DENY')
  const etag = imgRes.headers.get('etag')
  assert.ok(etag)
  assert.equal((await fetch(origin + workBefore.cover.url, { headers: { 'If-None-Match': etag } })).status, 304)

  // 4. 非审核员/未认领作者调用 cover/clear 返回 403
  await reader('works/' + id + '/cover/clear', { reason: '无权清除' }, 403)
  await author('works/' + id + '/cover/clear', { reason: '未认领作者' }, 403)
  assert.equal(existsSync(diskFile), true)

  // 5. 审核员调用成功清除 works.data.cover、删除磁盘文件并记录 history/events
  const cleared = await staff('works/' + id + '/cover/clear', { reason: '版权方要求撤下' })
  assert.equal(cleared.ok, true)
  assert.equal(existsSync(diskFile), false)
  assert.equal((await fetch(origin + workBefore.cover.url)).status, 404)
  assert.equal(JSON.parse(db.prepare('SELECT data FROM works WHERE id=?').get(id).data).cover, undefined)
  const feedAfter = await client()('feed')
  assert.equal(feedAfter.sites.find((s) => s.id === id).cover, null)
  assert.ok(db.prepare("SELECT id FROM history WHERE work=? AND action='清除封面'").get(id))
  assert.ok(db.prepare("SELECT id FROM events WHERE target=? AND action='清除封面'").get(id))

  // 6. 已认领且在有效期的作者可自主清除封面，过期则拒绝
  await runAdmin(['set-cover', id, 'logo', validWebp, '#eef2ec'], dir)
  assert.equal(existsSync(diskFile), true)
  db.prepare('UPDATE works SET verified_until=? WHERE id=?').run(Date.now() - 1000, id)
  await author('works/' + id + '/cover/clear', {}, 403)
  db.prepare('UPDATE works SET verified_until=? WHERE id=?').run(Date.now() + DAY, id)
  assert.equal((await author('works/' + id + '/cover/clear', { reason: '作者自行替换' })).ok, true)
  assert.equal(existsSync(diskFile), false)
})

test('好站线索投递箱 · 免登录投递限流排重、零公开读取与审核台采纳转稿交叉复核', async (t) => {
  const { db, account, client } = await fixture(t)
  const guest = client()
  const member = await account('线索读者')
  const staffA = await account('线索审核甲', 'reviewer')
  const staffB = await account('线索审核乙', 'reviewer')

  // 1. 免登录游客成功提交 2 条合法线索，重复提交与已收录作品 URL 返回 409
  const firstUrl = 'https://nom-first.school.edu.cn/'
  const secondUrl = 'https://nom-second.school.edu.cn/'
  assert.deepEqual(
    await guest('nominations', {
      url: firstUrl,
      title: '光学实验小站',
      pitch: '拖动棱镜角度观察色散曲线变化',
      campusHint: '浙江大学',
    }),
    { ok: true }
  )
  await guest('nominations', { url: firstUrl, pitch: '重复投递' }, 409)
  assert.deepEqual(
    await guest('nominations', { url: secondUrl, pitch: '点开时间轴试听合成器音效' }),
    { ok: true }
  )
  const existingWork = db.prepare("SELECT url FROM works WHERE kind!='lab' LIMIT 1").get()
  await guest('nominations', { url: existingWork.url, pitch: '已在库站点' }, 409)

  // 2. 游客与普通会员零公开读取通道，也无权调用审核处理接口
  await guest('nominations', undefined, 401)
  await member('nominations', undefined, 404)
  await guest('review', undefined, 401)
  await member('review', undefined, 403)
  await guest('review/nominations/1', { action: 'dismiss' }, 401)
  await member('review/nominations/1', { action: 'dismiss' }, 403)

  // 3. 审核员可见待处理线索，可忽略或采纳转稿，且采纳者不能自审通过
  const queueBefore = await staffA('review')
  assert.equal(queueBefore.nominations.length, 2)
  const [firstNom, secondNom] = queueBefore.nominations
  assert.equal(firstNom.url, firstUrl)
  assert.equal(firstNom.title, '光学实验小站')
  assert.equal(firstNom.campusHint, '浙江大学')

  await staffA('review/nominations/' + secondNom.id, { action: 'dismiss' })
  await staffA('review/nominations/' + secondNom.id, { action: 'dismiss' }, 409)

  const promoted = await staffA('review/nominations/' + firstNom.id, {
    ...example,
    action: 'promote',
    name: '光学实验小站',
    author: 'nom-first.school.edu.cn',
    description: '拖动棱镜角度观察色散曲线变化',
  })
  assert.equal(promoted.ok, true)
  assert.ok(promoted.id)

  const queueAfter = await staffA('review')
  assert.equal(queueAfter.nominations.length, 0)
  const promotedWork = queueAfter.works.find((w) => w.id === promoted.id)
  assert.ok(promotedWork)
  assert.equal(promotedWork.status, 'pending')
  assert.equal(promotedWork.self, true)

  // 采纳者本人不能自审通过（403），需另一名审核员批准
  await staffA('works/' + promoted.id + '/review', { ...promotedWork, ...approve }, 403)
  await staffB('works/' + promoted.id + '/review', { ...promotedWork, ...approve })
  const feed = await guest('feed')
  assert.ok(feed.sites.some((s) => s.id === promoted.id))

  // 4. 独立实例校验非法 URL（HTTP / 内网 / 含凭据 / 同源）均返回 400，且同 IP 第 6 次投递触发 429
  const fresh = await fixture(t)
  const guest2 = fresh.client()
  for (const bad of [
    'http://campus.edu.cn/demo',
    'https://127.0.0.1/demo',
    'https://a:b@campus.edu.cn/demo',
    fresh.origin + '/#discover',
  ]) {
    await guest2('nominations', { url: bad, pitch: '进去点一下按钮看动画' }, 400)
  }
  assert.deepEqual(
    await guest2('nominations', { url: 'https://nom-fifth.school.edu.cn/', pitch: '第 5 次请求通过' }),
    { ok: true }
  )
  await guest2('nominations', { url: 'https://nom-sixth.school.edu.cn/', pitch: '超限第 6 次触发 429' }, 429)
})

test('75 天临期预警与一键续期 · 单周期去重通知、窗口与认领校验、审核队列投影与复审清零', async (t) => {
  const { db, account } = await fixture(t)
  const author = await account('续期作者')
  const other = await account('无关读者')
  const staff = await account('续期审核', 'reviewer')

  const { id } = await author('studio', {
    ...example,
    name: '力学演示站',
    url: 'https://renew-demo.school.edu.cn/',
  })
  const initialItem = (await author('studio')).items.find((item) => item.id === id)
  await staff('works/' + id + '/review', { ...initialItem, ...approve })

  const authorId = db.prepare('SELECT id FROM users WHERE name=?').get('续期作者').id
  const now = Date.now()

  // 1. 距到期 14 天（第 76 天）：连续运行两次 warnExpiringReviews()，仅发 1 条站内通知与 1 条事件
  const reviewed76DaysAgo = now - 76 * DAY
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(reviewed76DaysAgo, id)
  warnExpiringReviews(db, now)
  warnExpiringReviews(db, now)

  const warnEvents = db
    .prepare("SELECT * FROM events WHERE action='临期提醒' AND target=?")
    .all(id)
  assert.equal(warnEvents.length, 1)
  const warnNotices = db
    .prepare("SELECT * FROM notices WHERE user=? AND work=? AND message LIKE '%不足 15 天%'")
    .all(authorId, id)
  assert.equal(warnNotices.length, 1)

  // 2. 非作者返回 404；未认领作者返回 403；已认领但未满 69 天（距到期 > 21 天）返回 409
  await other('works/' + id + '/renew', { note: '他人越权申请' }, 404)
  await author('works/' + id + '/renew', { note: '未认领尝试续期' }, 403)

  db.prepare('UPDATE works SET verified_until=?,reviewed=? WHERE id=?').run(
    now + 30 * DAY,
    now - 60 * DAY,
    id
  )
  await author('works/' + id + '/renew', { note: '未进入 21 天续期窗口' }, 409)

  // 3. 已认领作者在临期窗口（第 76 天）申请续期成功，studio 与 reviewQueue 均返回临期与续期字段
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(reviewed76DaysAgo, id)
  const renewRes = await author('works/' + id + '/renew', {
    note: '原站核心交互稳定运行，申请快速续期复核',
  })
  assert.deepEqual(renewRes, { ok: true, id })

  // 同周期重复申请被 409 拦截
  await author('works/' + id + '/renew', { note: '重复提交续期' }, 409)

  const studioItem = (await author('studio')).items.find((item) => item.id === id)
  assert.equal(studioItem.expiresAt, reviewed76DaysAgo + REVIEW_LIFE)
  assert.equal(studioItem.expiringSoon, true)
  assert.equal(studioItem.renewRequested?.note, '原站核心交互稳定运行，申请快速续期复核')
  assert.equal(typeof studioItem.renewRequested?.at, 'number')

  const reviewItem = (await staff('review')).works.find((item) => item.id === id)
  assert.equal(reviewItem.expiresAt, reviewed76DaysAgo + REVIEW_LIFE)
  assert.equal(reviewItem.expiringSoon, true)
  assert.equal(reviewItem.renewRequested?.note, '原站核心交互稳定运行，申请快速续期复核')

  // 4. 审核员复审通过刷新 reviewed 后，expiringSoon 与 renewRequested 自动清零
  await staff('works/' + id + '/review', { ...reviewItem, ...approve, note: '复核通过，准予续期' })
  const afterStudio = (await author('studio')).items.find((item) => item.id === id)
  const afterReview = (await staff('review')).works.find((item) => item.id === id)
  assert.equal(afterStudio.expiringSoon, false)
  assert.equal(afterStudio.renewRequested, null)
  assert.equal(afterReview.expiringSoon, false)
  assert.equal(afterReview.renewRequested, null)
  assert.equal(afterReview.expiresAt, afterReview.reviewed + REVIEW_LIFE)
})
