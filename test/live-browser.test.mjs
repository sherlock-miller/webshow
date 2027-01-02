import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
const execFileAsync = promisify(execFile)
import { fixture, example, approve, temp } from './live-helper.mjs'
import { issueInvite } from '../live/auth.mjs'
import { directoryFiles } from '../live/directory.mjs'
import { adaptShowcaseHTML } from '../live/server.mjs'
import { runAdmin } from '../live/admin.mjs'

const get = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const nav = async (page, name) => {
  const target = page.getByRole('link', { name, exact: true })
  await target.click()
  await visible(page.locator('nav [aria-current=page]').filter({ hasText: name }))
}
const visible = async (node) => node.first().waitFor({ state: 'visible' })
const opened = async (page, origin) => {
  const url = new URL(origin)
  if (url.pathname === '/' && !url.search && !url.hash) url.hash = 'discover'
  await page.goto(url.href)
  await visible(page.locator('#name'))
}
async function browser(t) {
  const b = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const errors = [],
    requests = []
  const page = async (width = 1280) => {
    const p = await b.newPage({ viewport: { width, height: 860 }, hasTouch: width < 600 })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (error) => errors.push(error.message))
    p.on('request', (req) => {
      if (req.url().startsWith('https://')) requests.push(new URL(req.url()).hostname)
    })
    return p
  }
  t.after(async () => {
    await b.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
  })
  return page
}

test('发现页沿用选刊的纸色与字体，登录弹窗不显示空值', async t => {
  const { origin } = await fixture(t)
  const p = await (await browser(t))(390)
  await opened(p, origin)
  const theme = () => p.evaluate(() => ({
    paper: getComputedStyle(document.documentElement).backgroundColor,
    title: getComputedStyle(document.querySelector('h1')).fontFamily,
    brand: document.querySelector('.brand').textContent,
    button: getComputedStyle(document.querySelector('#open, #visit')).backgroundColor,
    panel: getComputedStyle(document.querySelector('#feature')).backgroundColor,
  }))
  const home = await theme()
  await p.click('#account')
  assert.doesNotMatch(await p.innerText('#modal'), /null|undefined/)
  assert.equal(await p.locator('dialog').evaluate(el => getComputedStyle(el).backgroundColor), home.panel)
  await p.click('#close')
  await p.getByRole('link', { name: '选刊', exact: true }).click()
  await visible(p.locator('#visit'))
  assert.deepEqual(await theme(), home)
  await p.click('.brand')
  await p.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await visible(p.locator('#flowBar'))
  await p.locator('#accountNav').getByRole('link', { name: '发现', exact: true }).click()
  await visible(p.locator('#name'))
})

test('正式页面 · 桌面与触屏发现、真实互动预览、设备筛选和游客收藏', { timeout: 60000 }, async (t) => {
  const { origin } = await fixture(t)
  const create = await browser(t)
  const p = await create()
  await opened(p, origin)
  assert.match(await p.locator('#name').innerText(), /网络检测/)
  assert.equal(await p.locator('iframe').count(), 0)
  const original = await p.locator('#open').getAttribute('href')
  await get(p, '更多操作').click()
  await get(p, '复制原站地址').click()
  assert.equal(await p.locator('dialog code').innerText(), original)
  await get(p, '关闭').click()
  await p.locator('#save').click()
  await nav(p, '收藏')
  await visible(p.getByRole('heading', { name: '我的收藏' }))
  const download = p.waitForEvent('download')
  await get(p, '导出收藏').click()
  const saved = await download
  assert.equal(saved.suggestedFilename(), 'webshow-saved.json')
  await nav(p, '发现')
  await visible(p.getByRole('heading', { name: '发现独立网站' }))
  await p.locator('#search').fill('画幅 1200')
  await visible(p.getByRole('heading', { name: '画幅换算器' }))
  const frame = p.frameLocator('#frame iframe')
  await frame.getByLabel('宽度（像素）').fill('1200')
  await frame.getByRole('button', { name: '4:3', exact: true }).click()
  await visible(frame.getByText('1200 × 900 px', { exact: true }))
  await p.reload()
  await visible(p.getByRole('heading', { name: '画幅换算器' }))
  await get(p, '主题合集').click()
  await get(p, /科学实验室/).click()
  await visible(p.getByRole('heading', { name: '科学实验室' }))
  await get(p, '随机看看').click()
  await get(p, '全部').click()
  await get(p, '默认排序').click()
  await p.locator('#modal').getByText('按兴趣优先', { exact: true }).click()
  await visible(get(p, '按兴趣优先'))
  const m = await create(390)
  await opened(m, origin)
  await visible(m.getByRole('heading', { name: '轨道实验室' }))
  const session = await m.context().newCDPSession(m)
  const rect = await m.locator('.bar').boundingBox()
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 170, y: rect.y + 20 }],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 170, y: rect.y - 72 }],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await visible(m.getByRole('heading', { name: '信号与系统笔记' }))
  await get(m, '显示全部设备').click()
  await m.locator('#search').fill('网络检测')
  await visible(m.getByRole('heading', { name: /网络检测/ }))
  for (const width of [320, 360, 375, 390, 414, 680, 681, 768, 1024, 1440]) {
    await m.setViewportSize({ width, height: 800 })
    const dimensions = await m.evaluate(() => [
      document.documentElement.scrollWidth,
      ...Array.from(
        document.querySelectorAll('#filters button, #topics'),
        (n) => n.getBoundingClientRect().right
      ),
    ])
    assert(Math.max(...dimensions) <= width + 1, '横向溢出 ' + width)
  }
})

test(
  '正式页面 · 随机探索同一轮不重复，保留进度，换分类时继续遵守筛选和下架状态',
  { timeout: 60000 },
  async (t) => {
    const { origin, db } = await fixture(t)
    const create = await browser(t)
    const p = await create()
    await opened(p, origin)
    const title = () => p.locator('#name').innerText()
    const visited = new Set([await title()])
    const shuffle = get(p, '随机看看')
    for (let n = 1; n < 6; n++) {
      if (n === 3) {
        await p.reload()
        await visible(p.locator('#name'))
        assert(visited.has(await title()))
      }
      await shuffle.click()
      visited.add(await title())
      assert.equal(visited.size, n + 1)
    }
    await shuffle.click()
    await visible(get(p, '再看一轮'))
    const last = await title()
    await get(p, '再看一轮').click()
    assert.notEqual(await title(), last)
    await get(p, '实用工具').click()
    await visible(p.locator('#category').filter({ hasText: '实用工具' }))
    db.prepare("UPDATE works SET status='paused' WHERE kind!='lab'").run()
    await p.reload()
    await visible(p.locator('#name'))
    for (let n = 0; n < 2; n++) {
      await shuffle.click()
      if (await get(p, '再看一轮').isVisible()) await get(p, '再看一轮').click()
      assert(['画幅换算器', '色值工坊'].includes(await title()))
    }
    await shuffle.click()
    await get(p, '换个分类').click()
    assert.equal(await get(p, '全部').getAttribute('aria-pressed'), 'true')
    assert.equal(await p.locator('#position').innerText(), '1 / 5')
  }
)

test('正式页面 · 语言排序、筛选、收藏、刷新和直达链接遵守同一在架范围', async (t) => {
  const { origin, db, account, client } = await fixture(t)
  const author = await account('投稿者')
  const staff = await account('编辑', 'admin')
  await author('studio', { ...example, language: '<em>英文</em>' }, 400)
  const { id } = await author('studio', { ...example, language: '英文' })
  const item = (await author('studio')).items[0]
  assert.equal(item.language, '英文')
  await staff('works/' + id + '/review', { ...item, ...approve })
  // Simulate a database created before language metadata was introduced.
  db.prepare("UPDATE works SET data=json_remove(data,'$.language') WHERE id='orbit'").run()
  const sites = (await client()('feed')).sites
  assert.equal(sites.find(s=>s.id==='orbit').language, '中文')
  assert.equal(sites.find(s=>s.id===id).language, '英文')
  const create = await browser(t)
  const page = await create(375)
  await opened(page,origin)
  const lang = page.getByLabel('按语言筛选')
  const first = () => page.locator('#name').textContent()
  assert.equal(await first(),example.name)
  const net = page.getByLabel('按网络条件筛选')
  await net.selectOption('cn')
  assert.match(await page.innerText('#category'),/站内打开/)
  await net.selectOption('unknown')
  assert.equal(await first(),example.name)
  await net.selectOption('')
  await get(page,'默认排序').click()
  await page.getByLabel('推荐语言').selectOption('中文')
  await page.locator('#modal').getByText('按兴趣优先',{exact:true}).click()
  await visible(get(page,'按兴趣优先'))
  assert.equal(await first(),'轨道实验室')
  await lang.selectOption('英文')
  assert.equal(await first(),example.name)
  assert.ok(await page.isDisabled('#shuffle'))
  await page.click('#save')
  await page.reload()
  await visible(page.locator('#feature'))
  assert.equal(await lang.inputValue(),'英文')
  assert.equal(await first(),example.name)
  await lang.selectOption('中文')
  await page.goto(origin+'/?work='+id)
  await visible(page.locator('#name').filter({hasText:example.name}))
  assert.equal(await lang.inputValue(),'')
  await nav(page,'收藏')
  await lang.selectOption('英文')
  assert.equal(await first(),example.name)
  await author('works/'+id+'/withdraw',(await author('studio')).items[0])
  await page.reload()
  await visible(page.getByText('没有符合条件的作品。'))
  assert.equal(await page.getAttribute('#open','href'),null)
})

test('正式页面 · 两个独立会话完成注册、投稿、审核、互动与撤回', { timeout: 90000 }, async (t) => {
  const { origin, db } = await fixture(t)
  const create = await browser(t)
  const manager = await create()
  const author = await create(390)
  const register = async (page, code, name) => {
    await opened(page, origin)
    await get(page, '登录').click()
    await get(page, '使用邀请码注册').click()
    await page.getByLabel('用户名').fill(name)
    await page.locator('[name=code]').fill(code)
    await page.locator('[name=password]').fill(crypto.randomUUID())
    await page.locator('[name=accept]').check()
    await get(page, '注册并登录').click()
    const recovery = page.locator('dialog code')
    await visible(recovery)
    const original = await recovery.innerText()
    await page.keyboard.press('Escape')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    )
    assert.equal(await recovery.innerText(), original)
    assert(await page.locator('dialog').isVisible())
    await get(page, '已妥善保存，继续使用').click()
    await visible(get(page, name))
    assert.equal(await recovery.count(), 0)
  }
  await register(manager, issueInvite(db, null, 'admin').code, '编辑部')
  await nav(manager, '管理')
  await get(manager, '创建邀请码').click()
  const code = await manager.locator('dialog code').innerText()
  await get(manager, '关闭').click()
  await register(author, code, '许同学')
  assert.equal(await author.locator('#review-link').isVisible(), false)
  await nav(author, '投稿')
  await get(author, '新建投稿').click()
  await author.locator('[name=role]').selectOption('我是作者')
  for (const field of ['url', 'name', 'author', 'description', 'task', 'expected']) {
    await author.locator('#modal [name=' + field + ']').fill(example[field])
  }
  await author.getByLabel('原站语言').selectOption('中文、英文')
  await author.locator('[name=consent]').check()
  await get(author, '提交审核').click()
  await visible(author.getByText('待审核', { exact: true }))
  await get(author, '按日查看').click()
  assert.equal(await author.locator('dialog meter').count(), 30)
  assert.equal(await author.locator('dialog').evaluate((d) => d.scrollWidth > d.clientWidth), false)
  await get(author, '关闭').click()
  await nav(manager, '审核台')
  await get(manager, '审核投稿').click()
  assert.match(await manager.locator('#modal').innerText(),/中文、英文/)
  for (const name of ['content', 'functional']) await manager.locator('[name=' + name + ']').check()
  await manager.locator('[name=note]').fill('实测入射角与折射角联动，来源符合要求。')
  await get(manager, '通过并收录').click()
  await visible(get(manager, '已收录 2'))
  await nav(author, '发现')
  await author.locator('#search').fill(example.name)
  await visible(author.locator('#name').filter({ hasText: example.name }))
  await author.selectOption('#lang','英文')
  assert.equal(await author.locator('#position').innerText(),'1 / 1')
  assert.match(await author.locator('#category').innerText(),/中文、英文/)
  await get(author, '点赞').click()
  await get(author, '评论 0').click()
  await author.locator('[name=text]').fill('角度读数很直观')
  await get(author, '提交审核').click()
  await visible(author.getByText('仅自己可见 · 待审核'))
  await get(author, '关闭').click()
  await get(manager, '刷新记录').click()
  await get(manager, '留言 1').click()
  await get(manager, '通过留言').click()
  await get(manager, '确认发布').click()
  await visible(get(manager, '留言 0'))
  const guest = await create()
  await opened(guest, origin)
  await guest.locator('#search').fill(example.name)
  await visible(guest.getByRole('heading', { name: example.name }))
  await get(guest, '评论 1').click()
  await visible(guest.getByText('角度读数很直观'))
  await nav(author, '投稿')
  await get(author, '撤回').click()
  await get(author, '确认撤回').click()
  await visible(author.getByText('已撤回', { exact: true }))
  await guest.reload()
  await visible(guest.getByText('没有符合条件的作品。'))
  assert.equal(await guest.locator('#open').getAttribute('href'), null)
})

test('目录插槽 · 可修改公开版文案及属性，缺失、重复、错位或残留公开入口时拒绝启动', async () => {
  const markers = ['public-comments-start', 'public-comments-end', 'live-head-slot',
    'public-friends-start', 'public-friends-end', 'edition-label-start', 'edition-label-end']
    .map(name => '<!--webshow:' + name + '-->')
  for (const file of directoryFiles.filter(file => file.endsWith('.html'))) {
    const html = await readFile(new URL('../showcase/' + file, import.meta.url), 'utf8')
    const adapt = source => adaptShowcaseHTML(file, source)
    const reject = source => assert.throws(() => adapt(source), {
      message: 'Showcase HTML slot contract broken in ' + file,
    })
    const live = adapt(html)
    assert.doesNotMatch(html, /connect-src/i)
    assert.match(live, /default-src 'none'; connect-src 'self'; style-src 'self';/)
    reject(html.replace("default-src 'none';", "default-src 'none'; connect-src *;"))
    reject(html.replace("default-src 'none';", "default-src 'self';"))
    assert.match(html, /community\.html/)
    assert.match(html, /comments\.js/)
    assert.doesNotMatch(html, /\/directory\.(js|css)/)
    assert.doesNotMatch(live, /comments\.js|community\.html|公开静态版|<!--webshow:/)
    assert.equal(adapt(html.replace('class="friends-link"', 'data-nav="public" class="other"')
      .replace('>朋友</a>', '>好友圈</a>').replace('公开静态版。', '公开版。')
      .replace(/<script defer src="([^"]*comments\.js)"/, '<script src="$1" defer')), live)
    for (const marker of markers) {
      reject(html.replace(marker, ''))
      reject(html.replace(marker, marker + marker))
    }
    reject(html.replace(markers[0], '').replace(markers[1], markers[1] + markers[0]))
    reject(html.replace(markers[2], '').replace('<body>', '<body>' + markers[2]))
    reject(html.replace('</head>', '<script defer src="/directory.js"></script></head>'))
    reject(html.replace('</head>', '<link rel="stylesheet" href="/directory.css"></head>'))
    reject(html.replace('</head>', '<script defer src="comments.js"></script></head>'))
    reject(html.replace('</nav>', '<a href="community.html">朋友</a></nav>'))
  }
})

test('正式页面 · 网站库和选刊可进入各自的站点评论区', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)
  const p = await create(360)
  const reader = await account('读者一')
  const [name, value] = reader.state.cookie.split('=')
  await p.context().addCookies([{ name, value, url: origin }])
  async function checkDirectory(path) {
    assert.equal(new URL(p.url()).pathname, '/showcase/' + path)
    assert.equal(await p.locator('head script[defer][src="/directory.js"]').count(), 1)
    assert.ok(await p.locator('head link[href="/directory.css"]').evaluate(link => link.sheet?.cssRules.length > 0))
    assert.equal(await p.locator('script[src*="comments.js"], a[href*="community.html"], .gh-comments').count(), 0)
    assert.equal(await p.locator('nav a[href="/#circle"]').innerText(), '朋友')
    assert.equal(await p.locator('.brand').getAttribute('href'), '/')
    assert.match(await p.innerText('footer'), /账号版选刊。/)
    for (const width of [320, 390, 768, 1707, 360]) {
      await p.setViewportSize({ width, height: 860 })
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' ' + width)
    }
  }
  await opened(p, origin)
  await p.getByRole('link', { name: '网站库' }).click()
  await visible(get(p, '评论'))
  await checkDirectory('library/index.html')
  const hoverColors = async button => {
    await button.hover()
    return button.evaluate(el => {
      const { color, backgroundColor } = getComputedStyle(el)
      return [color, backgroundColor]
    })
  }
  const shareColors = await hoverColors(get(p, '分享'))
  assert.deepEqual(await hoverColors(get(p, '评论')), shareColors, '评论和分享应使用相同的悬停前景色和背景色')
  const url = await p.locator('#open').getAttribute('href')
  await get(p, '评论').click()
  await visible(p.locator('.thread textarea'))
  assert.equal(await p.locator('.thread a').getAttribute('href'), url)
  await p.locator('.thread textarea').fill('这是我的体验。')
  await get(p, '提交审核').click()
  await visible(p.getByText('仅自己可见 · 待审核'))
  await p.goto(origin + '/showcase/index.html')
  await checkDirectory('index.html')
  await p.locator('.stream-link').click()
  await visible(p.locator('#flowBar'))
  await get(p, '下一个 ↑').click()
  const next = await p.locator('#open').getAttribute('href')
  await get(p, '评论').click()
  await visible(p.locator('.thread textarea'))
  assert.equal(await p.locator('.thread a').getAttribute('href'), next)
  await p.goBack()
  await visible(p.locator('#flowBar'))
  assert.equal(await p.locator('#open').getAttribute('href'), next)
  await p.goto(origin + '/showcase/index.html')
  await get(p, '评论').click()
  await visible(p.getByText('还没有评论。来分享第一条使用体验。'))
  assert.notEqual(await p.locator('.thread a').getAttribute('href'), url)
})

test('正式页面 · 大学圈跟网站库共享账号版评论和站点地址', async t=>{
  const {origin}=await fixture(t)
  const p=await (await browser(t))(390)
  await opened(p,origin)
  await p.getByRole('link',{name:'大学圈',exact:true}).click()
  await p.locator('a[href="#circle=zju"]').click()
  const url='https://muchili-code.github.io/'
  await visible(p.locator('#open[href="'+url+'"]'))
  assert.equal(await p.locator('a[href="/#circle"]').count(),1)
  assert.equal(await p.locator('.gh-comments').count(),0)
  await get(p,'评论').click()
  await visible(p.locator('.thread'))
  assert.equal(await p.locator('.thread a').first().getAttribute('href'),url)
  assert.equal(await p.locator('.thread h1').innerText(),"Muchili's Blog")
  await p.goBack()
  await visible(p.locator('#circleBar'))
  assert.equal(await p.locator('#open').getAttribute('href'),url)
})

test('正式页面 · 从评论区交朋友，回关、查找同学、查看动态与取关', { timeout: 90000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const author = await account('许同学')
  const reader = await account('林同学')
  const staff = await account('值班编辑', 'admin')
  const { id } = await author('studio', example)
  await staff('works/' + id + '/review', { ...(await author('studio')).items[0], ...approve })
  const comment = await author('works/orbit/comment', { text: '调小速度看看轨道会怎么变。' })
  await staff('review/comment', { ...comment, approve: true })
  const create = await browser(t)
  async function visit(user, width) {
    const p = await create(width)
    const [name, value] = user.state.cookie.split('=')
    await p.context().addCookies([{ name, value, url: origin }])
    await opened(p, origin + '/?work=orbit')
    return p
  }
  const a = await visit(reader, 390)
  await get(a, '评论 1').click()
  await a.locator('dialog textarea').fill('稍后再发')
  await get(a, '关注').click()
  await visible(get(a, '已关注'))
  assert.equal(await a.locator('dialog textarea').inputValue(), '稍后再发')
  await get(a, '关闭').click()
  const b = await visit(author, 1280)
  await get(b, '通知').click()
  await get(b, '回关').click()
  await visible(get(b, '互相关注'))
  await get(b, '关闭').click()
  await nav(a, '朋友')
  await visible(get(a, '朋友 1'))
  await visible(a.locator('.circle-cover').filter({ hasText: example.name }))
  await get(a, '找同学').click()
  await a.locator('dialog input').fill('许同学')
  await get(a, '查找').click()
  await a.locator('dialog .person-name').click()
  await visible(a.locator('dialog .circle-cover'))
  await a.locator('dialog .circle-cover').click()
  await visible(a.locator('#name').filter({ hasText: example.name }))
  await visible(a.locator('#author').getByText('互相关注'))
  const second = await author('studio',{...example,url:example.url+'new',name:'光的反射'})
  const submission = (await author('studio')).items.find(item=>item.id===second.id)
  await staff('works/'+second.id+'/review',{...submission,...approve})
  await get(a,'通知').click()
  await visible(a.locator('dialog').getByText('你关注的作者发布了新作品。'))
  await a.locator('dialog .notice').filter({hasText:'光的反射'}).getByText('查看作品').click()
  await visible(a.locator('#name').filter({hasText:'光的反射'}))
  await nav(a, '朋友')
  await get(a, '朋友 1').click()
  await visible(get(a, '作品 2'))
  await get(a, '互相关注').click()
  await visible(get(a, '朋友 0'))
  await get(a, '粉丝 1').click()
  await visible(get(a, '回关'))
  await get(a, '关注动态').click()
  assert.equal(await a.locator('.circle-cover').count(), 0)
  assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})

test('正式页面 · 读者用默认快投提交，审核员复核后作品进入发现页', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)
  async function signedIn(user, width) {
    const page = await create(width)
    const [name, value] = user.state.cookie.split('=')
    await page.context().addCookies([{ name, value, url: origin }])
    await opened(page, origin)
    return page
  }
  const reader = await signedIn(await account('快投读者'), 320)
  const reviewer = await signedIn(await account('值班审核员', 'reviewer'), 1280)
  const title = '棱镜折射演示'
  const url = 'https://www.prism.school.edu.cn/light/'
  const author = 'prism.school.edu.cn'
  const task = '把入射角调到 45°'
  const expected = '右侧折射角读数随之改变'
  const description = '适合用可调角度的棱镜实验复习折射。'

  await nav(reader, '投稿')
  await get(reader, '新建投稿').click()
  const modal = reader.locator('#modal')
  const more = modal.locator('details.more-fields')
  assert.equal(await modal.locator('[name=role]').inputValue(), '我来推荐')
  assert.equal(await more.getAttribute('open'), null)
  assert.equal(await modal.locator('[name=author]').isVisible(), false)
  for (const width of [320, 390, 768, 1440]) {
    await reader.setViewportSize({ width, height: 860 })
    assert.equal(await reader.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth), true, '宽度 ' + width)
  }
  await reader.setViewportSize({ width: 320, height: 860 })
  for (const [name, value] of Object.entries({ url, name: title, task, expected, description })) {
    await modal.locator('[name=' + name + ']').fill(value)
  }
  await modal.getByText('查看卡片预览', { exact: true }).click()
  await visible(modal.getByRole('heading', { name: title }))
  await visible(modal.getByText(author, { exact: true }))
  await visible(modal.getByText(task + ' ' + expected, { exact: true }))
  await modal.locator('[name=consent]').check()
  assert.equal(await more.getAttribute('open'), null)
  assert.equal(await modal.locator('[name=author]').isVisible(), false)
  await get(reader, '提交审核').click()
  await visible(reader.getByText('待审核', { exact: true }))

  await nav(reviewer, '审核台')
  const card = reviewer.locator('article').filter({ hasText: title })
  await visible(card.getByText(author + ' · 科研演示 · 未标注 · 手机与桌面', { exact: false }))
  await get(card, '审核投稿').click()
  const review = reviewer.locator('#modal')
  await visible(review.getByText(author + ' · 未标注 · 手机与桌面 · 无需登录', { exact: true }))
  await visible(review.getByText(description, { exact: true }))
  await visible(review.getByText('操作　' + task, { exact: true }))
  await visible(review.getByText('预期　' + expected, { exact: true }))
  for (const name of ['content', 'functional']) await review.locator('[name=' + name + ']').check()
  await review.locator('[name=note]').fill('核对了原站署名及棱镜示例的角度联动。')
  await get(reviewer, '通过并收录').click()
  await visible(get(reviewer, '已收录 2'))

  await nav(reader, '发现')
  await reader.locator('#search').fill(title)
  await visible(reader.getByRole('heading', { name: title }))
  assert.equal(await reader.locator('#open').getAttribute('href'), url)
  await nav(reader, '投稿')
  await get(reader, '修订重投').click()
  assert.notEqual(await more.getAttribute('open'), null)
  assert.equal(await modal.locator('[name=author]').inputValue(), author)
})

test('正式页面 · ICP 备案号页脚规范链接、侵权撤下指引弹窗与外站跳转提示', { timeout: 60000 }, async (t) => {
  const { origin } = await fixture(t, { config: { policy: '浙ICP备2027000001号-1', contact: 'ops@example.com' } })
  const create = await browser(t)
  const p = await create(390)
  await opened(p, origin)

  await visible(p.locator('.external-note'))
  const icpLink = p.locator('footer #policy a')
  await visible(icpLink)
  assert.equal(await icpLink.getAttribute('href'), 'https://beian.miit.gov.cn/')
  assert.equal(await icpLink.getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await icpLink.textContent(), '浙ICP备2027000001号-1')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

  await p.locator('#takedown').click()
  await visible(p.locator('#modal'))
  await visible(p.locator('#modal').getByText('我的投稿', { exact: false }))
  assert.equal(await p.locator('#modal code.copy').textContent(), 'ops@example.com')
  await get(p, '关闭').click()

  const xss = await fixture(t, { config: { policy: '<script>window.__pwned=1</script>京ICP备2027000002号' } })
  const p2 = await create(1280)
  await opened(p2, xss.origin)
  assert.equal(await p2.evaluate(() => window.__pwned), undefined)
  assert.equal(await p2.locator('footer #policy script').count(), 0)
  assert.equal(await p2.locator('footer #policy a').getAttribute('href'), 'https://beian.miit.gov.cn/')
  assert.equal(await p2.locator('footer #policy').textContent(), '<script>window.__pwned=1</script>京ICP备2027000002号')
})

test('正式页面 · 外部作品动态封面真实加载、零外网请求、logo 品牌卡与撤下后无缝回退海报', { timeout: 60000 }, async (t) => {
  const { origin, dir, account } = await fixture(t)
  const workDir = temp(t)
  const webpPath = join(workDir, 'cover.webp')
  writeFileSync(
    webpPath,
    Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64')
  )
  const staff = await account('封面巡检', 'reviewer')
  const workId = 'curated-anagnoraxis-network'
  await runAdmin(['set-cover', workId, 'og', webpPath, '#ece8dc'], dir)

  const create = await browser(t)
  const p = await create(1280)
  await opened(p, origin)
  assert.match(await p.locator('#name').innerText(), /网络检测/)

  const coverImg = p.locator('#frame img.cover-img')
  await visible(coverImg)
  const loaded = await coverImg.evaluate((img) => ({
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    src: new URL(img.src).pathname,
  }))
  assert.equal(loaded.complete, true)
  assert.ok(loaded.naturalWidth > 0)
  assert.equal(loaded.src, `/media/covers/works/${workId}-r1.webp`)
  assert.equal(await p.locator('#frame .poster-copy').count(), 0)

  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 860 })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      '动态封面横向溢出 ' + width
    )
  }

  // 切换为 logo 纸质品牌卡
  await runAdmin(['set-cover', workId, 'logo', webpPath, '#f5f2ea'], dir)
  await p.setViewportSize({ width: 1280, height: 860 })
  await p.goto(origin + '/?work=' + workId)
  await visible(p.locator('#frame .cover-logo .cover-logo-badge img.cover-img'))
  assert.equal(
    await p.locator('#frame img.cover-img').evaluate((img) => img.complete && img.naturalWidth > 0),
    true
  )

  // 审核员撤下封面后刷新，自动回退原有海报
  await staff('works/' + workId + '/cover/clear', { reason: '测试撤下' })
  await p.reload()
  await visible(p.locator('#frame .external .poster-copy'))
  assert.equal(await p.locator('#frame img.cover-img').count(), 0)
})

test('正式页面 · 网站库云收藏同步到收藏页并支持取消收藏与无溢出展示', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)
  const reader = await account('云收藏读者')
  const p = await create(390)
  const [name, value] = reader.state.cookie.split('=')
  await p.context().addCookies([{ name, value, url: origin }])

  const sessionReady = p.waitForResponse((r) => r.url().endsWith('/api/session') && r.status() === 200)
  await p.goto(origin + '/showcase/library/index.html')
  await sessionReady
  await visible(p.locator('#bookmark'))
  const siteTitle = (await p.locator('#title').textContent()).trim()
  const siteUrl = await p.locator('#open').getAttribute('href')
  await p.locator('#bookmark').click()
  await visible(p.locator('#bookmark[aria-pressed="true"]'))

  assert.equal(await p.evaluate(() => localStorage.getItem('webshow-library-saves-v1')), null)
  await p.reload()
  await visible(p.locator('#bookmark[aria-pressed="true"]'))
  await p.goto(origin + '/#saved')
  const dirSection = p.locator('#saved-directory')
  await visible(dirSection)
  await visible(dirSection.getByText(siteTitle, { exact: true }))
  assert.equal(await dirSection.getByRole('link', { name: '打开原站' }).getAttribute('href'), siteUrl)
  for (const width of [390, 320, 768, 1707]) {
    await p.setViewportSize({ width, height: 860 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  }
  for (const label of ['导出收藏', '导出书签 HTML']) {
    const download = p.waitForEvent('download')
    await get(p, label).click()
    const content = await readFile(await (await download).path(), 'utf8')
    if (label === '导出收藏') assert.equal(JSON.parse(content)[0].url, siteUrl)
    else assert.ok(content.includes('HREF="' + siteUrl.replaceAll('&', '&amp;') + '"'))
  }

  await get(dirSection, '取消收藏').click()
  await dirSection.waitFor({ state: 'hidden' })
  await p.reload()
  await visible(p.getByText('还没有收藏。点击作品旁的书签，留到下次看。'))
})

test('正式页面 · 游客本机收藏登录后一键导入合并并持久化', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)
  const p = await create(1280)

  await p.goto(origin + '/showcase/index.html')
  await visible(p.locator('#save'))
  const pickTitle = (await p.locator('#heading').textContent()).trim()
  await p.locator('#save').click()
  await visible(p.locator('#save[aria-pressed="true"]'))
  await p.goto(origin + '/showcase/library/index.html')
  await visible(p.locator('#bookmark'))
  const libraryUrl = await p.locator('#open').getAttribute('href')
  await p.locator('#bookmark').click()
  await visible(p.locator('#bookmark[aria-pressed="true"]'))

  const reader = await account('导入云读者')
  const [name, value] = reader.state.cookie.split('=')
  await p.context().addCookies([{ name, value, url: origin }])
  await p.goto(origin + '/#saved')

  const importBtn = get(p, '导入本机收藏')
  await visible(importBtn)
  await importBtn.click()
  await visible(p.locator('#saved-directory').getByText(pickTitle, { exact: true }))
  await importBtn.waitFor({ state: 'hidden' })

  await p.reload()
  await visible(p.locator('#saved-directory').getByText(pickTitle, { exact: true }))
  assert.ok((await p.locator('#saved-directory a[target="_blank"]').evaluateAll(links => links.map(a => a.href))).includes(libraryUrl))
})

test('正式页面 · 根首页游客与登录态直达连续逛、慢会话不阻塞首卡、站标回流与夜间弹窗', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)

  // 游客访问根首页，慢会话不得阻塞连续逛首卡展示
  const guest = await create(1280)
  let releaseSession
  const sessionHeld = new Promise((resolve) => { releaseSession = resolve })
  await guest.route('**/api/session', async (route) => {
    await sessionHeld
    await route.continue()
  })
  await guest.goto(origin, { waitUntil: 'commit' })
  await guest.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await visible(guest.locator('#flowBar'))
  await visible(guest.locator('#open[href]'))
  const firstGuestUrl = await guest.locator('#open').getAttribute('href')
  await guest.locator('#nextSite').click()
  assert.notEqual(await guest.locator('#open').getAttribute('href'), firstGuestUrl)
  releaseSession()

  // 从发现页点击站标回流，且夜间模式弹窗对比清晰
  await guest.locator('#accountNav a', { hasText: '发现页账号' }).click()
  await visible(guest.locator('#name'))
  await visible(guest.locator('#account'))
  await guest.locator('select[data-appearance]').selectOption('dark')
  assert.equal(await guest.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await guest.locator('#account').click()
  await visible(guest.locator('dialog[open]'))
  assert.equal(
    await guest.locator('dialog').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(36, 37, 32)'
  )
  await guest.locator('#close').click()
  await guest.locator('.brand').click()
  await guest.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await visible(guest.locator('#flowBar'))
  assert.equal(await guest.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await guest.goBack()
  await visible(guest.locator('#name'))

  // 登录态访问根首页同样直达连续逛
  const reader = await account('首页直达读者')
  const member = await create(390)
  const [name, value] = reader.state.cookie.split('=')
  await member.context().addCookies([{ name, value, url: origin }])
  await member.goto(origin, { waitUntil: 'commit' })
  await member.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await visible(member.locator('#flowBar'))
  await visible(member.locator('#open[href]'))
})

test('发布冒烟 · smoke-live 针对本地回环服务验证根首页连续逛、发现页与全部实验交互', { timeout: 60000 }, async (t) => {
  const { origin } = await fixture(t)
  const scriptPath = fileURLToPath(new URL('../scripts/smoke-live.mjs', import.meta.url))
  const { stdout } = await execFileAsync(process.execPath, [scriptPath, origin], {
    env: { ...process.env },
    timeout: 55000,
  })
  const summary = JSON.parse(stdout.trim())
  assert.equal(summary.ready, true)
  assert.ok(summary.works > 0)
  assert.ok(Array.isArray(summary.interactions) && summary.interactions.length > 0)
})

test('正式页面 · 游客免登录投递好站线索与审核台采纳送审或忽略（含 320px 与夜间模式）', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const create = await browser(t)

  // 1. 游客在 320px 窄屏与夜间模式下打开「投递好站线索」提交两条线索
  const guest = await create(320)
  await opened(guest, origin)
  await guest.locator('select[data-appearance]').selectOption('dark')
  assert.equal(await guest.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert(
    await guest.evaluate(() => {
      const btn = document.getElementById('nominate')
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        Boolean(btn) &&
        btn.getBoundingClientRect().right <= innerWidth + 1
      )
    }),
    '320px 发现页投递入口不应横向溢出'
  )

  await get(guest, '投递好站线索').click()
  await visible(guest.locator('dialog[open]'))
  assert(
    await guest.evaluate(() => {
      const dialog = document.querySelector('dialog[open]')
      return (
        dialog.scrollWidth <= dialog.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth
      )
    }),
    '320px 投递弹窗不应横向溢出'
  )

  const form = guest.locator('#modal')
  await form.getByLabel('公开页面地址 (HTTPS)').fill('https://www.wave-lab.example.edu.cn/fft/')
  await form.getByLabel('进去先试哪一步 / 推荐看点').fill('拖动频率滑块观察实时频谱变化，直观理解傅里叶变换。')
  await form.getByLabel('站名（选填）').fill('傅里叶频谱实验室')
  await form.getByLabel('高校线索（选填）').fill('某大学信号课程组')
  await get(guest, '投递线索').click()
  await guest.locator('dialog[open]').waitFor({ state: 'hidden' })
  await visible(guest.getByText('线索已收到，感谢分享。'))

  // 第二条仅填必填项（无站名）
  await get(guest, '投递好站线索').click()
  await visible(guest.locator('dialog[open]'))
  await form.getByLabel('公开页面地址 (HTTPS)').fill('https://optics.school.edu.cn/lens')
  await form.getByLabel('进去先试哪一步 / 推荐看点').fill('调节焦距观察光线汇聚位置变化。')
  await get(guest, '投递线索').click()
  await guest.locator('dialog[open]').waitFor({ state: 'hidden' })
  await visible(guest.getByText('线索已收到，感谢分享。'))

  // 2. 审核员登录进入审核台「线索」标签页处理两条线索
  const reviewerUser = await account('线索审核员', 'reviewer')
  const reviewer = await create(1280)
  const [name, value] = reviewerUser.state.cookie.split('=')
  await reviewer.context().addCookies([{ name, value, url: origin }])
  await opened(reviewer, origin)
  await nav(reviewer, '审核台')

  const pendingTab = get(reviewer, /^待审核 /)
  const beforePending = Number((await pendingTab.innerText()).match(/\d+/)[0])
  await get(reviewer, '线索 2').click()

  const firstCard = reviewer.locator('article').filter({ hasText: '傅里叶频谱实验室' })
  await visible(firstCard)
  await visible(firstCard.getByText('某大学信号课程组'))
  await firstCard.getByRole('button', { name: '采纳并送审' }).click()
  await visible(reviewer.locator('dialog[open]'))

  const promoteModal = reviewer.locator('#modal')
  assert.equal(await promoteModal.getByLabel('作品名称').inputValue(), '傅里叶频谱实验室')
  assert.equal(await promoteModal.getByLabel('作者署名').inputValue(), 'wave-lab.example.edu.cn')
  assert.equal(
    await promoteModal.getByLabel('一句话推荐理由').inputValue(),
    '拖动频率滑块观察实时频谱变化，直观理解傅里叶变换。'
  )
  await promoteModal.getByLabel('进去先试哪一步？（核心操作）').fill('拖动频率滑块到 440Hz')
  await promoteModal.getByLabel('会看到什么变化？（预期结果）').fill('右侧频谱主峰同步移动')
  await promoteModal.getByLabel('以上信息可公开分享，不含私人链接或访问凭据。').check()
  await get(reviewer, '采纳并提交审核').click()
  await visible(get(reviewer, '线索 1'))
  await visible(get(reviewer, '待审核 ' + (beforePending + 1)))

  // 验证第二条（无站名时显示域名）被忽略后移除
  const secondCard = reviewer.locator('article').filter({ hasText: 'optics.school.edu.cn' })
  await visible(secondCard)
  await secondCard.getByRole('button', { name: '忽略' }).click()
  await visible(reviewer.locator('dialog[open]'))
  await get(reviewer, '确认忽略').click()
  await visible(get(reviewer, '线索 0'))
  await visible(reviewer.getByText('当前没有相关记录。'))
})

test('正式页面 · 作者工作台临期一键申请续期与审核台临期复核分组', { timeout: 60000 }, async (t) => {
  const { db, origin, account } = await fixture(t)
  const authorClient = await account('临期作者')
  const reviewerClient = await account('临期审核员', 'reviewer')

  const { id } = await authorClient('studio', {
    ...example,
    name: '临期续期测试站',
    url: 'https://renew-ui.example.edu.cn/',
  })
  const submission = (await authorClient('studio')).items.find((item) => item.id === id)
  await reviewerClient('works/' + id + '/review', { ...submission, ...approve })
  const { user: authorUser } = await authorClient('session')
  const now = Date.now()
  db.prepare('UPDATE works SET owner=?, verified_until=?, reviewed=? WHERE id=?').run(
    authorUser.id,
    now + 30 * 86400000,
    now - 80 * 86400000,
    id
  )

  const create = await browser(t)

  // 1. 作者进入工作台看到剩余天数与「申请续期」按钮，提交后变为「已申请续期」
  const author = await create(390)
  const [aName, aVal] = authorClient.state.cookie.split('=')
  await author.context().addCookies([{ name: aName, value: aVal, url: origin }])
  await opened(author, origin)
  await nav(author, '投稿')

  const studioCard = author.locator('article').filter({ hasText: '临期续期测试站' })
  await visible(studioCard)
  await visible(studioCard.getByText(/距 90 天复审到期剩余 (9|10|11) 天/))
  assert(
    await author.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    '390px 工作台临期提示不应横向溢出'
  )
  await studioCard.getByRole('button', { name: '申请续期' }).click()
  await visible(author.locator('dialog[open]'))
  await author.locator('#modal').getByLabel(/续期说明/).fill('原站可正常访问，核心操作与预期结果均未变化。')
  await get(author, '提交续期申请').click()
  await author.locator('dialog[open]').waitFor({ state: 'hidden' })
  await visible(author.getByText('续期申请已提交，审核员将尽快复核。'))
  await visible(studioCard.getByText('已申请续期'))
  assert.equal(await studioCard.getByRole('button', { name: '申请续期' }).count(), 0)

  // 2. 审核员进入审核台「临期复核」分组看到该作品与作者续期说明，复审通过后移出分组
  const reviewer = await create(1280)
  const [rName, rVal] = reviewerClient.state.cookie.split('=')
  await reviewer.context().addCookies([{ name: rName, value: rVal, url: origin }])
  await opened(reviewer, origin)
  await nav(reviewer, '审核台')

  await get(reviewer, '临期复核 1').click()
  const reviewCard = reviewer.locator('article').filter({ hasText: '临期续期测试站' })
  await visible(reviewCard)
  await visible(reviewCard.getByText('作者已申请续期：原站可正常访问，核心操作与预期结果均未变化。'))
  await reviewCard.getByRole('button', { name: '重新核对' }).click()
  await visible(reviewer.locator('dialog[open]'))
  const modal = reviewer.locator('#modal')
  await modal.getByLabel('已核对内容、署名与授权').check()
  await modal.getByLabel('已实测核心操作，结果符合预期').check()
  await modal.getByLabel('审核依据（投稿人可见）').fill('复审通过，延续下一个 90 天周期。')
  await get(reviewer, '通过并收录').click()
  await reviewer.locator('dialog[open]').waitFor({ state: 'hidden' })

  await visible(get(reviewer, '临期复核 0'))
  await visible(reviewer.getByText('当前没有相关记录。'))
})

test('正式页面 · 审核台复审核对对照区与快捷批注模板（含 320px 与夜间模式）', { timeout: 60000 }, async (t) => {
  const { db, origin, account } = await fixture(t)
  const authorClient = await account('对比作者')
  const reviewerClient = await account('对比审核员', 'reviewer')

  const { id } = await authorClient('studio', {
    ...example,
    name: '复审对比测试站',
    url: 'https://compare-ui.example.edu.cn/',
  })
  const submission = (await authorClient('studio')).items.find((item) => item.id === id)
  await reviewerClient('works/' + id + '/review', { ...submission, ...approve })
  db.prepare('UPDATE works SET changed=1, checked=?, result=? WHERE id=?').run(
    Date.now() - 3600000,
    '页面文字有变化',
    id
  )

  const create = await browser(t)
  const reviewer = await create(1280)
  const [rName, rVal] = reviewerClient.state.cookie.split('=')
  await reviewer.context().addCookies([{ name: rName, value: rVal, url: origin }])
  await opened(reviewer, origin)
  await nav(reviewer, '审核台')

  await get(reviewer, '待复核 1').click()
  const card = reviewer.locator('article').filter({ hasText: '复审对比测试站' })
  await visible(card)
  const compare = card.locator('.review-compare')
  await visible(compare)
  await visible(compare.getByText('上次人工核验', { exact: true }))
  await visible(compare.getByText('当前巡检信号', { exact: true }))
  await visible(compare.getByText('核验依据　' + approve.note))
  await visible(compare.getByText('正文摘要已变更，请重新实测核心操作'))
  await visible(compare.getByText('自动巡检与离线差异简报仅供复核参考，不能替代人工实测核心操作。'))

  await card.getByRole('button', { name: '重新核对' }).click()
  await visible(reviewer.locator('dialog[open]'))
  const modal = reviewer.locator('#modal')
  const quickGroup = modal.getByRole('group', { name: '快捷批注模板' })
  await visible(quickGroup)
  await quickGroup.getByRole('button', { name: '实测核心操作与预期一致，署名清晰无登录墙' }).click()
  assert.equal(await reviewer.locator('dialog[open]').count(), 1)
  const noteInput = modal.locator('[name=note]')
  assert.equal(await noteInput.inputValue(), '实测核心操作与预期一致，署名清晰无登录墙')
  await quickGroup.getByRole('button', { name: '正文微调不影响核心试玩体验' }).click()
  assert.equal(
    await noteInput.inputValue(),
    '实测核心操作与预期一致，署名清晰无登录墙；正文微调不影响核心试玩体验'
  )
  assert.equal(await modal.locator('[name=content]').isChecked(), false)
  assert.equal(await modal.locator('[name=functional]').isChecked(), false)
  await reviewer.locator('#close').click()
  await reviewer.locator('dialog[open]').waitFor({ state: 'hidden' })

  await reviewer.setViewportSize({ width: 320, height: 860 })
  await reviewer.locator('select[data-appearance]').selectOption('dark')
  assert.equal(await reviewer.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert(
    await reviewer.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    '320px 夜间模式复审对比卡片不应横向溢出'
  )
  await card.getByRole('button', { name: '重新核对' }).click()
  await visible(reviewer.locator('dialog[open]'))
  assert(
    await reviewer.evaluate(() => {
      const dialog = document.querySelector('dialog[open]')
      return (
        dialog.scrollWidth <= dialog.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth
      )
    }),
    '320px 夜间模式审核弹窗快捷批注不应横向溢出'
  )
})

test('创作者个人主页、站长邻站书单连续逛与同行邀请发码端到端流程', { timeout: 60000 }, async (t) => {
  const { origin, db, account } = await fixture(t)
  const reviewerClient = await account('书单审核员', 'reviewer')
  const authorClient = await account('邻站站长')
  const { id } = await authorClient('studio', {
    ...example,
    name: '站长代表作',
    url: 'https://owner-work.example.edu.cn/',
  })
  const submission = (await authorClient('studio')).items.find((item) => item.id === id)
  await reviewerClient('works/' + id + '/review', { ...submission, ...approve })
  db.prepare('UPDATE works SET verified_until=? WHERE id=?').run(Date.now() + 86400000 * 30, id)

  const create = await browser(t)
  const authorPage = await create(1280)
  const [aName, aVal] = authorClient.state.cookie.split('=')
  await authorPage.context().addCookies([{ name: aName, value: aVal, url: origin }])
  await opened(authorPage, origin)
  await nav(authorPage, '朋友')

  await visible(get(authorPage, '邀请同行 (剩余 3)'))
  await get(authorPage, '我的资料与书单').click()
  await visible(authorPage.locator('dialog[open]'))
  const modal = authorPage.locator('#modal')
  await modal.locator('[name=campus]').fill('测试大学')
  await modal.locator('[name=bio]').fill('专注静态网站与可视化实验。')
  await get(authorPage, '保存个人资料').click()
  await visible(modal.getByText('审核中的简介：专注静态网站与可视化实验。'))

  await get(authorPage, '新建站长邻站书单').click()
  await modal.locator('[name=title]').fill('常逛邻站')
  await modal.locator('[name=intro]').fill('几位独立站长的作品')
  await modal.locator('.collection-item-row input[type=url]').fill('https://owner-work.example.edu.cn/')
  await modal.locator('.collection-item-row input[type=text]').fill('很有趣的交互设计')
  await modal.locator('[name=requestPublic]').check()
  await get(authorPage, '创建并保存').click()
  await visible(modal.getByText('常逛邻站'))
  await visible(modal.getByText('公开审核中'))
  await authorPage.locator('#close').click()

  await get(authorPage, '邀请同行 (剩余 3)').click()
  await get(authorPage, '确认签发').click()
  await visible(modal.locator('code.copy'))
  await authorPage.locator('#close').click()
  await visible(get(authorPage, '邀请同行 (剩余 2)'))

  const reviewerPage = await create(1280)
  const [rName, rVal] = reviewerClient.state.cookie.split('=')
  await reviewerPage.context().addCookies([{ name: rName, value: rVal, url: origin }])
  await opened(reviewerPage, origin)
  await nav(reviewerPage, '审核台')
  await get(reviewerPage, '简介与书单 2').click()
  await visible(reviewerPage.getByText('待审新简介　专注静态网站与可视化实验。'))
  await get(reviewerPage, '通过简介').click()
  await get(reviewerPage, '确认公开').click()
  await visible(get(reviewerPage, '简介与书单 1'))
  await get(reviewerPage, '简介与书单 1').click()
  await visible(reviewerPage.getByText('常逛邻站'))
  await visible(reviewerPage.getByText('很有趣的交互设计'))
  await get(reviewerPage, '通过公开').click()
  await get(reviewerPage, '确认公开').click()
  await visible(get(reviewerPage, '简介与书单 0'))

  const guestPage = await create(1280)
  await opened(guestPage, origin)
  await guestPage.locator('#search').fill('站长代表作')
  await visible(guestPage.getByRole('heading', { name: '站长代表作' }))
  await guestPage.locator('#author').getByRole('button', { name: '邻站站长' }).click()
  await visible(guestPage.locator('dialog[open]'))
  const gModal = guestPage.locator('#modal')
  await visible(gModal.getByText('测试大学', { exact: true }))
  await visible(gModal.getByText('专注静态网站与可视化实验。'))
  await visible(gModal.getByText('站长邻站书单 · 常逛邻站'))
  await visible(gModal.getByText('很有趣的交互设计'))
  await guestPage.setViewportSize({ width: 320, height: 860 })
  await guestPage.locator('select[data-appearance]').selectOption('dark')
  assert(
    await guestPage.evaluate(() => {
      const dialog = document.querySelector('dialog[open]')
      return (
        dialog.scrollWidth <= dialog.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth
      )
    }),
    '320px 夜间模式创作者主页弹窗不应横向溢出'
  )
})
