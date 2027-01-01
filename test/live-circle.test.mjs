import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { digest, setAccess } from '../live/auth.mjs'
import { openDB } from '../live/db.mjs'
import { fixture, example, approve, temp } from './live-helper.mjs'

test('旧库补建关注表，重复打开保留关系和旧作品', (t) => {
  const dir = temp(t)
  const old = openDB(dir, { init: true })
  old.exec('DROP TRIGGER clear_social; DROP TABLE follows; DROP TABLE github_profiles;')
  old.close()
  const db = openDB(dir)
  db.exec(`INSERT INTO users(name,password,created,role) VALUES('Aa','',1,'member'),('Bb','',1,'member');
    INSERT INTO follows(follower,target,at) VALUES(1,2,1)`)
  db.close()
  const again = openDB(dir)
  assert.equal(again.prepare('SELECT count(*) n FROM follows').get().n, 1)
  assert(again.prepare('SELECT id FROM works WHERE id=?').get('orbit'))
  again.close()
})

test('找同学、单向关注、回关、取关与注销，账号不可用时隐藏', async (t) => {
  const { account, db, client } = await fixture(t)
  const a = await account('明月')
  const b = await account('海风')
  const guest = client()
  const toward = (c, on = true) => ({ id: c.user.id, name: c.user.name, on })
  const people = async (c) => (await c('session')).circle.people
  assert.equal((await guest('session')).circle, null)
  await guest('follow', toward(a), 401)
  await guest('people', { query: '明月' }, 401)
  await a('follow', toward(a), 400)
  await a('follow', toward(b, 1), 400)
  await a('follow', { ...toward(b), name: '海' }, 404)
  await a('follow', toward(b), 403, { 'X-Webshow-CSRF': '' })
  assert.equal((await a('people', { query: '海' })).person, null)
  assert.equal((await a('people', { query: '海风' })).person.id, b.user.id)
  await a('follow', toward(b))
  await a('follow', toward(b))
  assert.deepEqual(await people(b), [
    { id: a.user.id, name: '明月', github: null, following: 0, follower: 1 },
  ])
  assert.equal((await b('notices')).items.length, 1)
  await b('follow', toward(a))
  assert.equal((await people(a))[0].follower, 1)
  assert.equal((await people(b))[0].following, 1)
  await b('follow', toward(a, false))
  assert.equal((await people(a))[0].follower, 0)
  assert.equal((await a('notices')).items.length, 0)
  setAccess(db, '海风', 'disable')
  assert.deepEqual(await people(a), [])
  await a('follow', toward(b), 404)
  setAccess(db, '海风', 'enable')
  await b('auth/login', { name: '海风', password: b.password })
  await b('follow', toward(a))
  await a('auth/delete', { password: a.password })
  assert.deepEqual(await people(b), [])
  assert.equal((await b('notices')).items.length, 0)
  assert.equal(db.prepare('SELECT count(*) n FROM follows').get().n, 0)
})

test('新作仅在自荐首次过审时通知当前有效关注者，复审、代荐和取关后不再提醒', async t => {
  const {account, db} = await fixture(t)
  const author = await account('新作者')
  const reader = await account('关注者')
  const other = await account('停用读者')
  const staff = await account('值班编辑','admin')
  const follow = {id:author.user.id,name:author.user.name,on:true}
  await reader('follow',follow)
  await other('follow',follow)
  setAccess(db,other.user.name,'disable')
  const publish = async id => {
    const work = (await author('studio')).items.find(item=>item.id===id)
    await staff('works/'+id+'/review',{...work,...approve})
  }
  const {id} = await author('studio',example)
  assert.equal((await reader('session')).unread,0)
  await publish(id)
  assert.equal((await reader('session')).unread,1)
  const [notice] = (await reader('notices')).items
  assert.equal(notice.work,id)
  assert.match(notice.message,/新作品/)
  assert(!notice.message.includes(example.name))
  assert.equal(db.prepare('SELECT COUNT(*) n FROM notices WHERE user=?').get(other.user.id).n,0)
  await publish(id)
  await publish((await author('studio',{...example,role:'reader',url:example.url+'other'})).id)
  await reader('follow',{...follow,on:false})
  await publish((await author('studio',{...example,url:example.url+'later'})).id)
  assert.equal((await reader('notices')).items.length,1)
})

test('自荐展示站内作者、代荐不冒认，公开评论与回复按站点隔离', async (t) => {
  const { account, client } = await fixture(t)
  const author = await account('作者甲')
  const reader = await account('同学乙')
  const staff = await account('审核丙', 'admin')
  const guest = client()
  const publish = async (who, data) => {
    const { id } = await who('studio', data)
    await staff('works/' + id + '/review', { ...(await who('studio')).items[0], ...approve })
    return id
  }
  const first = await publish(author, example)
  const second = await publish(reader, { ...example, role: 'reader', url: example.url + 'v2' })
  const feed = (await guest('feed')).sites
  assert.equal(feed.find((s) => s.id === first).creator.id, author.user.id)
  assert.equal(feed.find((s) => s.id === second).creator, null)
  const path = 'works/' + first + '/'
  const { id } = await reader(path + 'comment', { text: '试试换一种颜色' })
  await staff('review/comment', { id, approve: true })
  await author('works/' + second + '/comment', { comment: id, text: '跨作品' }, 409)
  const reply = await author(path + 'comment', { comment: id, text: '收到' })
  await staff('review/comment', { id: reply.id, approve: true })
  const { comments } = await guest(path + 'comments')
  assert.equal(comments[0].replyTo, reader.user.name)
  assert.equal(comments[1].userId, reader.user.id)
  assert.equal((await guest('works/' + second + '/comments')).comments.length, 0)
})

test('目录只开放在架站点，评论独立于推荐，正式上架后合并并随作品暂停', async (t) => {
  const { client, account, db } = await fixture(t)
  const guest = client()
  const url = 'https://optical.toys/'
  const lookup = 'directory?site=' + encodeURIComponent(url)
  const site = await guest(lookup)
  const path = 'works/' + site.id + '/'
  assert.deepEqual((await guest(path + 'comments')).comments, [])
  assert(!db.prepare('SELECT id FROM works WHERE id=?').get(site.id))
  await guest('directory?site=https://unlisted.example/', undefined, 404)
  const a = await account('彩虹')
  const b = await account('审核员', 'admin')
  await a('works/dir-not-a-site/comment', { text: 'test' }, 404)
  await a(path + 'like', { on: true }, 400)
  const c = await a(path + 'comment', { text: '图案很好看' })
  assert(!(await guest('feed')).sites.some((s) => s.id === site.id))
  assert(!(await b('review')).works.some((s) => s.id === site.id))
  await b(path + 'review', approve, 409)
  await b('review/comment', { ...c, approve: true })
  assert.equal((await guest(path + 'comments')).comments.length, 1)
  const { id } = await a('studio', { ...example, url })
  await b('works/' + id + '/review', { ...(await a('studio')).items[0], ...approve })
  assert.equal((await guest(lookup)).id, id)
  await guest(path + 'comments', undefined, 409)
  assert.equal((await guest('works/' + id + '/comments')).comments[0].id, c.id)
  await a('works/' + id + '/withdraw', (await a('studio')).items[0])
  await guest('works/' + id + '/comments', undefined, 404)
  await guest(path + 'comments', undefined, 409)
})

test('GitHub 授权只绑定本会话，确认关注前复查目标，站内关系独立', async (t) => {
  const config = { github: { clientId: 'test-app', secret: 'app-secret' } }
  let remoteId = 34
  const writes = []
  let challenge
  const githubFetch = async (url, init) => {
    assert.equal(init.redirect, 'error')
    if (url.endsWith('/access_token')) {
      assert.equal(digest(init.body.get('code_verifier')), challenge)
      return Response.json({ access_token: 'token-' + init.body.get('code'), scope: 'user:follow' })
    }
    const token = init.headers.Authorization
    if (url.endsWith('/user'))
      return Response.json(token === 'Bearer token-x' ? { login: 'test-x', id: 34 } : { login: 'test-y', id: 56 })
    if (url.endsWith('/users/test-x')) return Response.json({ login: 'test-x', id: remoteId })
    writes.push({ url, token, method: init.method })
    return new Response(null, { status: 204 })
  }
  const { account, origin } = await fixture(t, { config, githubFetch })
  const x = await account('开发者')
  const y = await account('参观者')
  const authorize = async (c, code, target = {}) => {
    const { url } = await c('github/start', target)
    const params = new URL(url).searchParams
    assert.equal(params.get('redirect_uri'), origin + '/github/callback')
    assert.equal(params.get('scope'), target.id ? 'user:follow' : '')
    challenge = params.get('code_challenge')
    const state = params.get('state')
    await (c === x ? y : x)('github/exchange', { state, code }, 409)
    const result = await c('github/exchange', { state, code })
    assert(!JSON.stringify(result).includes('token-'))
    return { state: result.state }
  }
  const bind = await authorize(x, 'x')
  assert.equal((await x('session')).circle.github, null)
  await x('github/confirm', bind)
  await x('github/confirm', bind, 409)
  assert.equal((await y('people', { query: '@TEST-X' })).person.id, x.user.id)
  const target = { id: x.user.id, login: 'test-x' }
  const attempt = await authorize(y, 'y', target)
  remoteId++
  await y('github/confirm', attempt, 409)
  remoteId--
  const confirmed = await authorize(y, 'y', target)
  assert.deepEqual(writes, [])
  await y('github/confirm', confirmed)
  await y('github/confirm', confirmed, 409)
  assert.deepEqual(writes, [{ url: 'https://api.github.com/user/following/test-x', token: 'Bearer token-y', method: 'PUT' }])
  assert.deepEqual((await y('session')).circle.people, [])
  await x('github/unlink', {})
  assert.equal((await y('people', { query: '@test-x' })).person, null)
})

test('首次 GitHub 登录免邀请码，防止跨会话，改名仍保留关注身份', async (t) => {
  let login = 'Campus-X'
  const config = { github: {clientId:'test',secret:'test'} }
  const githubFetch = async url => Response.json(url.endsWith('/user') ?
    {id:789,login} : {access_token:'mock'})
  const { client,db } = await fixture(t,{config,githubFetch})
  const enter = async () => {
    const c = client()
    const base = 'github/login/'
    const {url} = await c(base+'start',{})
    const state = new URL(url).searchParams.get('state')
    await client()(base+'exchange',{state,code:'one'},409)
    const result = await c(base+'exchange',{state,code:'one'})
    await c(base+'confirm',{state:result.state,accept:true})
    return (await c('session')).user
  }
  const a = await enter()
  assert.equal(a.name,'@Campus-X')
  login = 'Campus-Y'
  const b = await enter()
  assert.equal(b.id,a.id)
  assert.equal(b.name,'@Campus-Y')
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1)
})

test('目录站点开放云收藏、取消收藏及作品转正时无缝迁移收藏', async (t) => {
  const { client, account, db } = await fixture(t)
  const guest = client()
  const url = 'https://optical.toys/'
  const site = await guest('directory?site=' + encodeURIComponent(url))
  const path = 'works/' + site.id + '/'
  const reader = await account('收藏读者')
  const other = await account('同行读者')
  const staff = await account('值班审核', 'admin')

  await reader('works/dir-not-a-site/save', { on: true }, 404)
  await reader('works/dir-not-a-site/save', { on: false }, 404)
  await reader(path + 'save', { on: 'yes' }, 400)
  assert(!db.prepare('SELECT id FROM works WHERE id=?').get(site.id))

  const saved = await reader(path + 'save', { on: true })
  assert.deepEqual(saved.saves, [site.id])
  assert.deepEqual(saved.savedDirectory, [{ id: site.id, name: site.name, url: site.url }])
  assert.deepEqual((await reader('session')).savedDirectory, [{ id: site.id, name: site.name, url: site.url }])

  const removed = await reader(path + 'save', { on: false })
  assert.deepEqual(removed.saves, [])
  assert.deepEqual(removed.savedDirectory, [])

  // Simulate an expired/unlisted dir-* row that the user had previously saved:
  // savedDirectory skips it, while unsaving still cleanly deletes the user's reaction.
  db.prepare(
    "INSERT INTO works(id,url,data,kind,status,updated) VALUES('dir-expired','/#comments/dir-expired','{\"name\":\"旧站\"}','reader','active',1)"
  ).run()
  db.prepare("INSERT INTO reactions(user,work,kind,at) VALUES(?,'dir-expired','save',1)").run(reader.user.id)
  assert.deepEqual((await reader('session')).savedDirectory, [])
  const cleaned = await reader('works/dir-expired/save', { on: false })
  assert(!cleaned.saves.includes('dir-expired'))

  // Both users save the directory entry; when approved as a formal work, saves migrate without PK conflict.
  await reader(path + 'save', { on: true })
  await other(path + 'save', { on: true })
  const { id } = await reader('studio', { ...example, url })
  // Pre-seed a duplicate save on the new work id for `other` to verify INSERT OR IGNORE safety.
  db.prepare("INSERT INTO reactions(user,work,kind,at) VALUES(?,?,'save',?)").run(other.user.id, id, Date.now())
  await staff('works/' + id + '/review', { ...(await reader('studio')).items[0], ...approve })

  assert(!db.prepare('SELECT id FROM works WHERE id=?').get(site.id))
  const readerSession = await reader('session')
  assert(readerSession.saves.includes(id))
  assert(!readerSession.saves.includes(site.id))
  assert.deepEqual(readerSession.savedDirectory, [])
  const otherSession = await other('session')
  assert(otherSession.saves.includes(id))
  assert(!otherSession.saves.includes(site.id))
})

test('POST /api/saves/import 校验并批量导入本机收藏，过滤非法或未收录网址', async (t) => {
  const { client, account, db } = await fixture(t)
  const guest = client()
  const reader = await account('导入读者')
  const staff = await account('导入审核', 'admin')

  await guest('saves/import', { urls: ['https://optical.toys/'] }, 401)
  await reader('saves/import', { urls: 'not-an-array' }, 400)
  await reader(
    'saves/import',
    { urls: Array.from({ length: 201 }, (_, i) => `https://a.example/${i}`) },
    400
  )

  const dirUrl = 'https://optical.toys/'
  const dirSite = await guest('directory?site=' + encodeURIComponent(dirUrl))

  const activeUrl = example.url + 'import-active'
  const { id: activeId } = await reader('studio', { ...example, url: activeUrl })
  await staff('works/' + activeId + '/review', { ...(await reader('studio')).items[0], ...approve })

  const withdrawnUrl = example.url + 'import-withdrawn'
  const { id: withdrawnId } = await reader('studio', { ...example, url: withdrawnUrl })
  await staff(
    'works/' + withdrawnId + '/review',
    { ...(await reader('studio')).items.find((item) => item.id === withdrawnId), ...approve }
  )
  await reader(
    'works/' + withdrawnId + '/withdraw',
    (await reader('studio')).items.find((item) => item.id === withdrawnId)
  )

  const beforeWorks = db.prepare('SELECT count(*) n FROM works').get().n
  const imported = await reader('saves/import', {
    urls: [
      activeUrl,
      dirUrl,
      dirUrl,
      withdrawnUrl,
      'https://unlisted.example/',
      'http://optical.toys/',
      'https://user:pass@optical.toys/',
      123,
    ],
  })

  assert.equal(imported.imported, 2)
  assert.equal(imported.skipped, 6)
  assert(imported.saves.includes(activeId))
  assert(imported.saves.includes(dirSite.id))
  assert.deepEqual(imported.savedDirectory, [{ id: dirSite.id, name: dirSite.name, url: dirSite.url }])
  // Only the valid directory placeholder row was added; no row created for unlisted external URLs.
  assert.equal(db.prepare('SELECT count(*) n FROM works').get().n, beforeWorks + 1)
  assert(!db.prepare('SELECT id FROM works WHERE url=?').get('https://unlisted.example/'))

  const again = await reader('saves/import', { urls: [activeUrl, dirUrl] })
  assert.equal(again.imported, 0)
  assert.equal(again.skipped, 2)
})
