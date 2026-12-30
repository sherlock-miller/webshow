import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startWebshow } from './server.mjs'

const candidate = {
  role: 'reader', url: 'https://Notes.Example:443/book/lesson-1#start', name: '观察星空', author: '小望',
  type: '课程笔记', device: '手机与桌面', login: '无需登录', description: '从星图认出北斗七星。',
  task: '打开「春季星图」。', expected: '图中标出了七颗星。',
}

test('投稿与人工复查', { timeout: 45000 }, async (t) => {
  const { origin, restart } = await startWebshow(t)
  const get = async (route) => (await fetch(origin + route)).json()
  const post = async (route, body, expected = 200) => {
    const response = await fetch(origin + route, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const data = await response.json()
    assert.equal(response.status, expected, data.error)
    return data
  }
  const path = '/api/submissions'
  const listed = async (id) => (await get('/api/feed')).sites.find((s) => s.id === id)
  const approve = { decision: 'approve', content: true, functional: true }
  const initialItems = (await get(path)).items
  await t.test('来源错误、正文过大、无效 UTF-8 和损坏的 JSON 均不写入记录', async () => {
    const send = async (body, status, type = 'application/json', source = origin) => {
      const response = await fetch(origin + path, {
        method: 'POST', headers: { Origin: source, 'Content-Type': type }, body,
      })
      assert.equal(response.status, status)
      assert.ok((await response.json()).error)
    }
    const valid = JSON.stringify(candidate)
    await send(valid, 403, 'application/json', 'https://reader.example')
    await send(valid, 415, 'text/plain')
    await send('{"name":', 400)
    await send(JSON.stringify({ ...candidate, description: '文'.repeat(6000) }), 413)
    const malformed = Buffer.from(valid)
    malformed[malformed.indexOf('星')] = 255
    await send(malformed, 400)
    assert.deepEqual((await get(path)).items, initialItems)
  })
  await t.test('新投稿留在待审列表，重启后可以继续处理', async () => {
    const { item } = await post(path, candidate, 201)
    assert.equal(item.status, 'pending')
    assert.equal(item.url, 'https://notes.example/book/lesson-1#start')
    assert.equal(item.revision, 1)
    assert.equal((await get('/api/feed')).sites.some((s) => s.id === item.id), false)
    await restart()
    const { items } = await get(path)
    assert.equal(items.length, initialItems.length + 1)
    assert.equal(items[0].id, item.id)
    assert.equal(items[0].expected, candidate.expected)
  })
  await t.test('检查地址时提前识别重复和私人链接，不创建记录也不预占网址', async () => {
    const check = path + '/check'
    const before = await get(path)
    await post(check, { url: 'https://NOTES.example.:443/book/lesson-1#start' }, 409)
    for (const url of ['https:///hello.example/', 'https://a..example/', 'https://.example.org/',
      'http://printer.local/', 'https://a.example/login#access_token=secret',
      'https://a.example/#/page?api-key=secret', 'https://a.example/?Password=secret',
      'https://a.example/\u0001test', 'https://a.example/#/docs?session_id=private']) {
      await post(check, { url }, 400)
      await post(path, { ...candidate, url }, 400)
    }
    const address = { url: 'https://NOTES.example:443/book/lesson-1#end' }
    assert.equal((await post(check, address)).url, 'https://notes.example/book/lesson-1#end')
    assert.deepEqual(await post(check, address), await post(check, address))
    assert.deepEqual(await get(path), before)
  })
  await t.test('只接收完整、可公开分享的网页信息；同一地址不能重复投稿', async () => {
    const url = 'https://notes.example/book/lesson-2'
    for (const fields of [
      { url: 'javascript:void(0)' }, { url: 'https://user:pwd@notes.example/' },
      { url: 'http://localhost:4173/' }, { url: 'http://127.1/' }, { url: 'http://192.168.0.1/' },
      { url: 'file:///home/index.html' }, { url: 'https://[::1]/page' }, { url: 'https://notes.example/?token=secret' },
      { name: '   ' }, { author: [] }, { description: '文'.repeat(241) }, { expected: '' },
      { type: '其他' }, { language: ['中文'] }, { device: '未知' }, { login: false }, { role: 'reviewer' },
    ]) {
      await post(path, { ...candidate, url, ...fields }, 400)
    }
    await post(path, { ...candidate, url: 'https://notes.example/book/lesson-1#start' }, 409)
    const { item } = await post(path, { ...candidate, url, name: '  双子座  ', status: 'active', claimed: true }, 201)
    assert.equal(item.name, '双子座')
    assert.equal(item.status, 'pending')
    assert.ok(!item.claimed)
    assert.equal((await get(path)).items.length, initialItems.length + 2)
  })
  await t.test('退回并注明原因，修订后仅当前版本的两项人工检查均通过才进入发现页', async () => {
    const { item } = await post(path, { ...candidate, url: 'https://sky.example/guide' }, 201)
    const route = path + '/' + item.id
    await post(route + '/review', { ...approve, functional: false, revision: 1 }, 400)
    await post(route + '/review', { decision: 'changes', revision: 1 }, 400)
    const returned = await post(route + '/review', { decision: 'changes', revision: 1, note: '请说明适用季节。' })
    assert.equal(returned.item.status, 'changes')
    assert.equal(returned.item.note, '请说明适用季节。')
    const revised = await post(route + '/edit', { ...candidate, revision: 1, name: '春季星空' })
    assert.equal(revised.item.revision, 2)
    assert.equal(revised.item.url, item.url)
    await post(route + '/review', { ...approve, revision: 1 }, 409)
    assert.equal(await listed(item.id), undefined)
    await post(route + '/review', { ...approve, revision: 2 })
    const visible = await listed(item.id)
    assert.equal(visible.name, '春季星空')
    assert.equal(visible.url, item.url)
    assert.equal(visible.external, true)
    assert.equal(visible.version, 2)
    assert.ok(!('note' in visible))
    await post(route + '/withdraw', { revision: 1 }, 409)
    await post(route + '/withdraw', { revision: 2 })
    assert.equal(await listed(item.id), undefined)
    await post(route + '/review', { ...approve, revision: 2 }, 409)
    const record = (await get(path)).items.find((s) => s.id === item.id)
    assert.equal(record.status, 'withdrawn')
    assert.ok(record.history.some((event) => event.revision === 1 && event.note === '请说明适用季节。'))
  })
  await t.test('认领演示仅对示例目录生效，不给自称作者的外站投稿授予权限', async (scope) => {
    const { sample } = await get(path)
    assert.equal(sample.url, 'https://signal.example/lin/sampling/')
    const { item } = await post(path, sample, 201)
    const route = path + '/' + item.id
    const { proof } = item
    assert.equal(proof.path, '/lin/sampling/webshow-verification.txt')
    const { item: other } = await post(path, { ...sample, url: 'https://signal.example/bo/page' }, 201)
    assert.ok(!other.proof)
    await post(path + '/' + other.id + '/claim', { revision: 1, ...proof }, 403)
    await post(route + '/claim', { revision: 1, ...proof, path: '/webshow-verification.txt' }, 403)
    await post(route + '/claim', { revision: 1, ...proof, code: 'expired' }, 403)
    const claim = await post(route + '/claim', { revision: 1, ...proof })
    assert.ok(claim.item.claimed)
    assert.equal(claim.item.status, 'pending')
    assert.ok(!claim.item.proof)
    await post(route + '/claim', { revision: 1, ...proof }, 409)
    await scope.test('并发通知同一版本只排一次，重启及审核后重发也不会重复入队', async () => {
      const notice = { revision: 1, release: '2026.12.2', note: '补充采样频率读数。' }
      await post(path + '/' + other.id + '/notify', notice, 403)
      await post(route + '/review', { ...approve, revision: 1 })
      assert.equal((await listed(item.id)).version, 1)
      const responses = await Promise.all([post(route + '/notify', notice), post(route + '/notify', notice)])
      assert.equal(responses.filter((r) => r.duplicate).length, 1)
      assert.equal(await listed(item.id), undefined)
      const queued = (await get(path)).items.find((s) => s.id === item.id)
      assert.equal(queued.status, 'pending')
      assert.equal(queued.revision, 2)
      assert.equal(queued.release, notice.release)
      assert.equal(queued.history.filter((e) => e.release === notice.release).length, 1)
      await post(route + '/review', { ...approve, revision: 1 }, 409)
      await post(route + '/review', { ...approve, revision: 2 })
      await restart()
      await post(route + '/notify', { release: notice.release, note: notice.note }, 409)
      await post(route + '/notify', { ...notice, revision: 99 }, 409)
      const repeated = await post(route + '/notify', notice)
      assert.ok(repeated.duplicate)
      assert.ok((await post(route + '/notify', { ...notice, revision: 2 })).duplicate)
      assert.equal((await listed(item.id)).version, 2)
      await post(route + '/notify', { ...notice, release: 'v3' }, 409)
      await post(route + '/notify', { ...notice, revision: 2, release: 'v3' })
      assert.equal(await listed(item.id), undefined)
    })
  })

  await t.test('轮询只取变化的内容，新投稿和审核立即使相应页面更新', async () => {
    const poll = async (route, previous, expected = 200) => {
      const headers = previous ? { 'If-None-Match': previous } : {}
      const response = await fetch(origin + route, { headers })
      assert.equal(response.status, expected, route)
      const tag = response.headers.get('etag')
      assert.ok(tag, '每个响应都要能标识内容版本')
      if (expected === 304) {
        assert.equal(tag, previous)
        assert.equal(await response.text(), '')
      } else if (previous) {
        assert.notEqual(tag, previous)
      }
      return tag
    }
    await post('/api/audit/scan', {})
    const feed = '/api/feed'
    const audit = await poll('/api/audit')
    const before = await poll(feed)
    const inbox = await poll(path)
    await poll('/api/audit', audit, 304)
    await poll(path, inbox, 304)
    const { item } = await post(path, { ...candidate, url: 'https://sky.example/december' }, 201)
    await poll(feed, before, 304)
    const pending = await poll(path, inbox)
    await post(path + '/' + item.id + '/review', { ...approve, revision: 1 })
    await poll(path, pending)
    const published = await poll(feed, before)
    await poll(feed, published, 304)
    assert.ok(await listed(item.id))
    await post(path + '/' + item.id + '/withdraw', { revision: 1 })
    await poll(feed, published)
    assert.equal(await listed(item.id), undefined)
  })

  await t.test('人工收录的首个外站可推荐，撤回后重启不会重新上架', async () => {
    const id = 'curated-anagnoraxis-network'
    const item = await listed(id)
    assert.equal(item.url, 'https://net.anagnoraxis.com/')
    assert.equal(item.external, true)
    await post(path + '/' + id + '/withdraw', { revision: item.version })
    await restart()
    assert.equal(await listed(id), undefined)
    assert.equal((await get(path)).items.filter((entry) => entry.id === id).length, 1)
    assert.equal((await get(path)).items.find((entry) => entry.id === id).status, 'withdrawn')
  })
})
