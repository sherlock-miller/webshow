import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { DAY, openDB } from '../live/db.mjs'
import { REVIEW_WINDOW, exportApprovedPicks } from '../scripts/export-showcase-picks.mjs'
import { approve, fixture, temp } from './live-helper.mjs'

const submission = (over = {}) => ({
  consent: true,
  name: '采样观察室',
  author: '物理教研组',
  url: 'https://sampling.demo-site.org/room/',
  role: 'author',
  type: '科研演示',
  language: '中文、英文',
  device: '手机与桌面',
  login: '无需登录',
  task: '把采样频率从 8 Hz 切换到 4 Hz。',
  description: '同一条波形，切换采样频率后采样点怎样拼出另一条曲线。',
  expected: '观测频率由 3 Hz 变为 1 Hz。',
  ...over,
})

test('只读脱敏导出 · 仅导出有效期内已过审外站作品，序列化结果零隐私字段', async (t) => {
  const { db, account } = await fixture(t)
  const author = await account('投稿人')
  const reviewer = await account('审核员', 'reviewer')
  const admin = await account('管理员', 'admin')
  const route = (id) => 'works/' + id + '/'
  const state = async (id) => (await author('studio')).items.find((work) => work.id === id)
  const approveWork = async (id, note) => reviewer(route(id) + 'review', { ...(await state(id)), ...approve, note })
  const now = Date.parse('2027-01-01T04:00:00Z')
  db.prepare("UPDATE works SET reviewed=? WHERE kind!='lab'").run(now - DAY)

  // 退过一次再通过：历史里同时存在退回意见和审核依据，导出只能带审核依据。
  const approved = await author('studio', submission())
  await reviewer(route(approved.id) + 'review', {
    ...(await state(approved.id)),
    decision: 'changes',
    note: '内部退回意见-勿外传',
  })
  await author(route(approved.id) + 'edit', { ...(await state(approved.id)), consent: true })
  await approveWork(approved.id, '公开摘要：核对了公开来源，实测滑块可改变读数。\n仅投稿人可见-勿外传')
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(Date.parse('2026-12-31T20:00:00Z'), approved.id)

  const pending = await author('studio', submission({ name: '待审作品', url: 'https://pending.demo-site.org/room/' }))
  const withdrawn = await author('studio', submission({ name: '撤回作品', url: 'https://withdrawn.demo-site.org/room/' }))
  await approveWork(withdrawn.id, '核对了公开来源。')
  await author(route(withdrawn.id) + 'withdraw', await state(withdrawn.id))
  const paused = await author('studio', submission({ name: '暂停作品', url: 'https://paused.demo-site.org/room/' }))
  await approveWork(paused.id, '核对了公开来源。')
  db.prepare("UPDATE works SET status='paused' WHERE id=?").run(paused.id)
  const expired = await author('studio', submission({ name: '过期作品', url: 'https://expired.demo-site.org/room/' }))
  await approveWork(expired.id, '核对了公开来源。')
  db.prepare('UPDATE works SET reviewed=? WHERE id=?').run(now - 91 * DAY, expired.id)
  const queried = await author('studio', submission({ name: '带参数作品', url: 'https://query.demo-site.org/room/?utm_source=news' }))
  await approveWork(queried.id, '核对了公开来源。')

  db.prepare('INSERT INTO visits(work,day,opens) VALUES(?,?,?)').run(approved.id, Math.floor(now / DAY), 4321)
  db.prepare('INSERT INTO comments(user,work,body,at,status) VALUES(?,?,?,?,?)').run(
    author.user.id,
    approved.id,
    '待审评论-勿外传',
    now,
    'pending'
  )
  db.prepare('INSERT INTO reports(user,work,at,note) VALUES(?,?,?,?)').run(author.user.id, approved.id, now, '举报记录-勿外传')
  const { code: invite } = await admin('manage/invite', {})

  const picks = exportApprovedPicks(db, { now })
  assert.deepEqual(
    picks.map((pick) => pick.url).sort(),
    ['https://net.anagnoraxis.com/', 'https://sampling.demo-site.org/room/']
  )
  for (const url of [
    'https://pending.demo-site.org/room/',
    'https://withdrawn.demo-site.org/room/',
    'https://paused.demo-site.org/room/',
    'https://expired.demo-site.org/room/',
    'https://query.demo-site.org/room/?utm_source=news',
  ]) {
    assert.ok(!picks.some((pick) => pick.url === url), url)
  }

  const pick = picks.find((entry) => entry.url === 'https://sampling.demo-site.org/room/')
  assert.match(pick.id, /^[a-z][a-z0-9-]*$/)
  assert.equal(pick.title, '采样观察室')
  assert.equal(pick.name, '采样观察室')
  assert.equal(pick.author, '物理教研组')
  assert.equal(pick.kind, '科研演示')
  assert.deepEqual(pick.languages, ['中文', '英文'])
  assert.equal(pick.checked, '2027-01-01')
  assert.equal(pick.intro, '同一条波形，切换采样频率后采样点怎样拼出另一条曲线。')
  assert.equal(pick.task, '把采样频率从 8 Hz 切换到 4 Hz。 预期：观测频率由 3 Hz 变为 1 Hz。')
  assert.equal(pick.reviewNote, '核对了公开来源，实测滑块可改变读数。')

  assert.equal(new Set(picks.map((entry) => entry.id)).size, picks.length)
  assert.equal(new Set(picks.map((entry) => entry.url)).size, picks.length)
  for (const entry of picks) {
    const dest = new URL(entry.url)
    assert.equal(dest.protocol, 'https:')
    assert.equal(dest.username + dest.password + dest.search, '')
    assert.match(entry.id, /^[a-z][a-z0-9-]*$/)
    assert.match(entry.checked, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(entry.intro && entry.name && entry.task && entry.author && entry.title && entry.kind)
  }

  const json = JSON.stringify(picks)
  for (const secret of [
    author.recovery,
    reviewer.recovery,
    admin.recovery,
    author.state.cookie.split('=')[1],
    reviewer.state.cookie.split('=')[1],
    invite,
    'scrypt1.',
    '内部退回意见-勿外传',
    '仅投稿人可见-勿外传',
    '待审评论-勿外传',
    '举报记录-勿外传',
    approved.id,
    '4321',
    '投稿人',
    '审核员',
    '管理员',
    '/lab/orbit',
    '轨道实验室',
  ]) {
    assert.ok(!json.includes(secret), '导出不应包含 ' + secret)
  }

  await approveWork(approved.id, '复审内部备注-勿外传')
  const again = exportApprovedPicks(db, { now: Date.now() + DAY })
  assert.equal(again.find((item) => item.id === pick.id).reviewNote, '复审通过')
  assert.doesNotMatch(JSON.stringify(again), /勿外传|实测滑块可改变读数/)
})

test('只读脱敏导出 · 90 天边界精确过滤，只读连接不改写库文件', (t) => {
  const dir = temp(t)
  const seed = openDB(dir, { init: true })
  const now = Date.parse('2027-01-01T04:00:00Z')
  const data = JSON.stringify({
    name: '边界作品',
    author: '边界作者',
    type: '实用工具',
    language: '英文',
    device: '仅桌面',
    login: '无需登录',
    task: '拖动滑块',
    description: '边界说明',
    expected: '读数变化',
  })
  const insert = seed.prepare(
    'INSERT INTO works(id,url,data,kind,status,updated,reviewed,next_check) VALUES(?,?,?,?,?,?,?,?)'
  )
  insert.run('edge-out', 'https://edge-out.demo-site.org/', data, 'author', 'active', now, now - REVIEW_WINDOW, null)
  insert.run('edge-in', 'https://edge-in.demo-site.org/', data, 'author', 'active', now, now - REVIEW_WINDOW + 1, null)
  insert.run('edge-lab', 'https://edge-lab.demo-site.org/', data, 'lab', 'active', now, now, null)
  insert.run('future', 'https://future.demo-site.org/', data, 'author', 'active', now, now + 1, null)
  seed.close()

  const file = join(dir, 'webshow.sqlite')
  const before = readFileSync(file)
  const db = openDB(dir, { readOnly: true })
  const picks = exportApprovedPicks(db, { now })
  assert.throws(() => db.prepare("UPDATE works SET status='paused'").run())
  db.close()

  assert.ok(before.equals(readFileSync(file)), '只读导出不应改写库文件')
  assert.deepEqual(
    picks.map((pick) => pick.url).sort(),
    ['https://edge-in.demo-site.org/', 'https://net.anagnoraxis.com/']
  )
  assert.deepEqual(picks.find((pick) => pick.url === 'https://edge-in.demo-site.org/').languages, ['英文'])
})

test('命令行导出读取 WAL 内最新数据，关闭库后也不在源目录创建附属文件', (t) => {
  const dir = temp(t)
  const db = openDB(dir, { init: true })
  const script = fileURLToPath(new URL('../scripts/export-showcase-picks.mjs', import.meta.url))
  const contents = () => Object.fromEntries(readdirSync(dir).map((name) => [name, readFileSync(join(dir, name))]))
  function verify() {
    const before = contents()
    const result = JSON.parse(execFileSync(process.execPath, [script, dir], { encoding: 'utf8' }))
    assert.deepEqual(contents(), before)
    assert.equal(result.count, 1)
    assert.equal(result.picks[0].name, '快照中的最新名称')
  }
  try {
    db.prepare("UPDATE works SET reviewed=?,data=json_set(data,'$.name',?) WHERE kind!='lab'").run(Date.now(), '快照中的最新名称')
    verify()
  } finally {
    db.close()
  }
  verify()
})
