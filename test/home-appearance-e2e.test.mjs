import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { chromium } from 'playwright'
import { fixture } from './live-helper.mjs'

const showcaseRoot = new URL('../showcase/', import.meta.url)
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
}

async function startPublicServer(t) {
  const server = createServer(async (req, res) => {
    const reqPath = new URL(req.url, 'http://127.0.0.1').pathname
    const stripped = reqPath.startsWith('/webshow/')
      ? reqPath.slice('/webshow/'.length)
      : reqPath.replace(/^\/+/, '')
    const rel = !stripped || stripped.endsWith('/') ? stripped + 'index.html' : stripped
    if (rel.includes('..')) {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      const body = await readFile(new URL(rel, showcaseRoot))
      const ext = rel.slice(rel.lastIndexOf('.'))
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return `http://127.0.0.1:${server.address().port}`
}

const rgb = (value) => value.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number)
function luminance(color) {
  const [r, g, b] = rgb(color).map((n) => {
    const c = n / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('公开静态版 · 根首页连续逛、全链路导航、外观切换、原站往返与五档视口对比度', { timeout: 60000 }, async (t) => {
  const origin = await startPublicServer(t)
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const errors = []
  const external = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'light', hasTouch: true })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    if (url.hostname === 'giscus.app') {
      return route.fulfill({ contentType: 'text/javascript', body: '' })
    }
    if (url.href === 'https://mock-external.example/') {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><body><h1>外站模拟页</h1></body>' })
    }
    external.push(url.href)
    return route.abort()
  })

  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e.message))

  // 根地址子路径直出连续逛，无选刊闪现
  await p.goto(origin + '/webshow/', { waitUntil: 'commit' })
  await p.waitForURL(origin + '/webshow/library/index.html#flow=1')
  await p.locator('#flowBar').waitFor({ state: 'visible' })
  await p.locator('#open[href]').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#feature').count(), 0)

  // 首卡 -> 键盘换站 -> 第二站切换夜间外观 -> 原站往返模拟 -> 刷新回看
  const firstUrl = await p.locator('#open').getAttribute('href')
  await p.keyboard.press('ArrowDown')
  const secondUrl = await p.locator('#open').getAttribute('href')
  assert.notEqual(secondUrl, firstUrl)

  await p.locator('#flowAppearance').selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.locator('#open').getAttribute('href'), secondUrl)

  // 模拟访问外站并返回，刷新后仍保留历史与外观
  await p.goto('https://mock-external.example/')
  await p.goBack()
  await p.locator('#flowBar').waitFor({ state: 'visible' })
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await p.reload()
  await p.locator('#flowBar').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#open').getAttribute('href'), secondUrl)
  await p.locator('#backSite').click()
  assert.equal(await p.locator('#open').getAttribute('href'), firstUrl)

  // 收藏并退出到列表，检查外观同步与范围筛选
  await p.locator('#bookmark').click()
  await p.locator('#bookmark[aria-pressed="true"]').waitFor({ state: 'visible' })
  await p.locator('#exitFlow').click()
  await p.locator('#browse').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#libraryAppearance').inputValue(), 'dark')

  // 巡检选刊、大学圈、朋友页在两种配色与五档视口下的对比度与无溢出
  for (const path of ['/webshow/index.html', '/webshow/library/index.html#circles', '/webshow/community.html']) {
    await p.goto(origin + path)
    const select = p.locator('select[data-appearance]:visible').first()
    await select.waitFor({ state: 'visible' })
    for (const mode of ['dark', 'light']) {
      await select.selectOption(mode)
      const colors = await p.evaluate(() => {
        const s = getComputedStyle(document.documentElement)
        return { bg: s.backgroundColor, fg: s.color }
      })
      assert.ok(contrast(colors.fg, colors.bg) >= 4.5, `${path} ${mode} 正文对比度不足`)
    }
    for (const width of [320, 390, 768, 1280, 1707]) {
      await p.setViewportSize({ width, height: 840 })
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `${path} ${width}px 横向溢出`
      )
    }
    await p.setViewportSize({ width: 1280, height: 860 })
  }
})

test('账号版 · 根首页连续逛、登录前后收藏、发现与受限路由、改主题不丢表单与滚动', { timeout: 60000 }, async (t) => {
  const { origin, account } = await fixture(t)
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const errors = []
  const external = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'light' })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    external.push(url.href)
    return route.abort()
  })
  const p = await context.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e.message))

  // 游客访问根首页直出连续逛
  await p.goto(origin + '/', { waitUntil: 'commit' })
  await p.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await p.locator('#flowBar').waitFor({ state: 'visible' })
  await p.locator('#open[href]').waitFor({ state: 'visible' })

  const first = await p.locator('#open').getAttribute('href')
  await p.keyboard.press('ArrowDown')
  assert.notEqual(await p.locator('#open').getAttribute('href'), first)

  // 进入发现页，测试改主题不重置表单与滚动位置
  await p.locator('#accountNav').getByRole('link', { name: '发现', exact: true }).click()
  await p.locator('#name').waitFor({ state: 'visible' })
  await p.locator('#search').fill('轨道')
  await p.evaluate(() => window.scrollTo(0, 180))
  const scrollBefore = await p.evaluate(() => window.scrollY)
  await p.locator('select[data-appearance]').selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.locator('#search').inputValue(), '轨道')
  assert.equal(await p.evaluate(() => window.scrollY), scrollBefore)
  await p.locator('#search').fill('')

  // 受限路由保留登录提示而不误跳连续逛
  for (const hash of ['#studio', '#review', '#manage']) {
    await p.goto(origin + '/' + hash)
    await p.locator('#workspace').waitFor({ state: 'visible' })
    assert.equal(new URL(p.url()).hash, hash)
  }

  // 登录后访问根首页直达连续逛，云收藏并检查五档视口与对比度
  const reader = await account('双版验收会员')
  const [name, value] = reader.state.cookie.split('=')
  await context.addCookies([{ name, value, url: origin }])
  await p.goto('about:blank')
  const sessionDone = p.waitForResponse((r) => r.url().endsWith('/api/session') && r.status() === 200)
  await p.goto(origin + '/', { waitUntil: 'commit' })
  await p.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await sessionDone
  await p.locator('#bookmark').waitFor({ state: 'visible' })
  const savedTitle = (await p.locator('#title').textContent()).trim()
  const saveDone = p.waitForResponse((r) => r.url().includes('/api/works/') && r.url().endsWith('/save') && r.status() === 200)
  await p.locator('#bookmark').click()
  await saveDone
  await p.locator('#bookmark[aria-pressed="true"]').waitFor({ state: 'visible' })

  await p.locator('#accountNav').getByRole('link', { name: '收藏', exact: true }).click()
  await p.locator('#saved-directory').waitFor({ state: 'visible' })
  await p.locator('#saved-directory').getByText(savedTitle, { exact: true }).waitFor({ state: 'visible' })

  for (const mode of ['dark', 'light']) {
    await p.locator('select[data-appearance]').selectOption(mode)
    const colors = await p.evaluate(() => {
      const s = getComputedStyle(document.documentElement)
      return { bg: s.backgroundColor, fg: s.color }
    })
    assert.ok(contrast(colors.fg, colors.bg) >= 4.5, `账号版 ${mode} 正文对比度不足`)
  }
  for (const width of [320, 390, 768, 1280, 1707]) {
    await p.setViewportSize({ width, height: 840 })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `账号版 ${width}px 横向溢出`
    )
  }
})

test('双版外观一致性 · 系统变化、手动覆盖、同源双标签、跨域隔离、拒绝存储、非法值与首帧无闪现', { timeout: 60000 }, async (t) => {
  const pubOrigin = await startPublicServer(t)
  const { origin: liveOrigin } = await fixture(t)
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const errors = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' })
  const tabA = await context.newPage()
  const tabB = await context.newPage()
  const crossTab = await context.newPage()
  for (const page of [tabA, tabB, crossTab]) {
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
  }

  // 首帧记录：在任何脚本/渲染前插入监控
  await tabA.addInitScript(() => {
    window.__firstFrame = null
    requestAnimationFrame(() => {
      window.__firstFrame = {
        theme: document.documentElement.dataset.theme,
        bg: getComputedStyle(document.documentElement).backgroundColor,
      }
    })
  })
  await tabA.goto(pubOrigin + '/webshow/index.html')
  await tabA.waitForFunction(() => window.__firstFrame !== null)
  assert.deepEqual(await tabA.evaluate(() => window.__firstFrame), {
    theme: 'dark',
    bg: 'rgb(25, 26, 23)',
  })

  // 同源双标签同步 + 跨域隔离
  await tabB.goto(pubOrigin + '/webshow/community.html')
  await crossTab.goto(liveOrigin + '/#discover')
  await tabA.locator('select[data-appearance]').selectOption('light')
  await tabB.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  assert.equal(await crossTab.evaluate(() => document.documentElement.dataset.theme), 'dark')

  // 非法存储值回退跟随系统
  await tabA.evaluate(() => localStorage.setItem('webshow.appearance', 'invalid-theme'))
  await tabA.reload()
  assert.equal(await tabA.locator('select[data-appearance]').inputValue(), 'system')
  assert.equal(await tabA.evaluate(() => document.documentElement.dataset.theme), 'dark')

  // 拒绝存储时仍可在当前页手动切换
  const blockedContext = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'light' })
  t.after(() => blockedContext.close())
  const blocked = await blockedContext.newPage()
  blocked.on('pageerror', (e) => errors.push(e.message))
  await blocked.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage disabled', 'SecurityError')
      },
    })
  })
  await blocked.goto(liveOrigin + '/#discover')
  await blocked.locator('select[data-appearance]').selectOption('dark')
  assert.equal(await blocked.evaluate(() => document.documentElement.dataset.theme), 'dark')
})

test('性能预算报告 · 根入口到首次换站耗时与首屏主线程任务采样', { timeout: 60000 }, async (t) => {
  const pubOrigin = await startPublicServer(t)
  const { origin: liveOrigin } = await fixture(t)
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  t.after(() => browser.close())

  async function sampleTarget(label, url) {
    const samples = []
    let maxTaskMs = 0
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 860 } })
      const page = await context.newPage()
      page.setDefaultTimeout(10000)
      const cdp = await context.newCDPSession(page)
      const traceEvents = []
      cdp.on('Tracing.dataCollected', (chunk) => {
        if (Array.isArray(chunk.value)) traceEvents.push(...chunk.value)
      })
      const traceDone = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve))
      await cdp.send('Tracing.start', {
        categories: 'toplevel,devtools.timeline',
        transferMode: 'ReportEvents',
      })

      const t0 = performance.now()
      await page.goto(url, { waitUntil: 'commit' })
      await page.locator('#flowBar').waitFor({ state: 'visible' })
      await page.locator('#open[href]').waitFor({ state: 'visible' })
      const first = await page.locator('#open').getAttribute('href')
      await page.locator('#nextSite').click()
      const second = await page.locator('#open').getAttribute('href')
      const elapsedMs = Math.round((performance.now() - t0) * 10) / 10
      assert.ok(first && second && first !== second)

      await cdp.send('Tracing.end')
      await traceDone
      for (const ev of traceEvents) {
        if ((ev.name === 'RunTask' || ev.name === 'ThreadControllerImpl::RunTask') && typeof ev.dur === 'number') {
          const ms = ev.dur / 1000
          if (ms > maxTaskMs) maxTaskMs = ms
        }
      }
      samples.push(elapsedMs)
      await context.close()
    }
    const medianMs = [...samples].sort((a, b) => a - b)[1]
    const roundedMaxTask = Math.round(maxTaskMs * 10) / 10
    const report = {
      target: label,
      browser: browser.version(),
      viewport: '1280x860',
      cache: 'fresh-context',
      samplesMs: samples,
      medianMs,
      maxMainThreadTaskMs: roundedMaxTask,
      budget1000ms: medianMs < 1000 ? 'PASS' : 'EXCEEDED_REVIEW',
      budget30ms: roundedMaxTask < 30 ? 'PASS' : 'EXCEEDED_REVIEW',
    }
    t.diagnostic(JSON.stringify(report))
    assert.ok(samples.every((ms) => Number.isFinite(ms) && ms > 0))
  }

  await sampleTarget('public-root', pubOrigin + '/webshow/')
  await sampleTarget('live-root', liveOrigin + '/')
})
