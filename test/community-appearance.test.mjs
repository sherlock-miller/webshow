import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'https://sherlock-miller.github.io/webshow/'
const client = `
  const config = document.currentScript.dataset
  const frame = document.createElement('iframe')
  frame.className = 'giscus-frame'
  frame.src = 'https://giscus.app/widget?' + new URLSearchParams(config)
  document.querySelector('.giscus').append(frame)
`
const widget = '<!doctype html><body><p>评论框</p></body>'

async function setup(t, colorScheme = 'light') {
  const b = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const context = await b.newContext({ viewport: { width: 1280, height: 860 }, colorScheme })
  const p = await context.newPage()
  p.setDefaultTimeout(12000)
  const errors = []
  const unexpected = []
  t.after(async () => {
    await b.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url())
    if (u.href.startsWith(base)) {
      let file = u.pathname.slice('/webshow/'.length)
      if (!file || file.endsWith('/')) file += 'index.html'
      if (!/^(library\/)?[\w.-]+$/.test(file)) return r.abort()
      const body = await readFile(new URL('../showcase/' + file, import.meta.url))
      const contentType = {
        js: 'text/javascript',
        css: 'text/css',
        svg: 'image/svg+xml',
        html: 'text/html; charset=utf-8',
      }[file.split('.').pop()]
      return r.fulfill({ body, contentType })
    }
    if (u.hostname === 'giscus.app') {
      const headers = { 'Access-Control-Allow-Origin': '*' }
      if (u.pathname === '/client.js') return r.fulfill({ headers, contentType: 'text/javascript', body: client })
      return r.fulfill({ contentType: 'text/html; charset=utf-8', body: widget })
    }
    unexpected.push(u.href)
    return r.abort()
  })
  return { p }
}

test('朋友页 · 独立页支持三档外观记忆、导航目标正确且五档视口无溢出', async (t) => {
  const { p } = await setup(t, 'dark')
  await p.goto(base + 'community.html')

  const select = p.locator('select[data-appearance]')
  await select.waitFor({ state: 'visible' })
  assert.equal(await select.getAttribute('aria-label'), '外观')
  assert.deepEqual(
    await select.locator('option').evaluateAll((opts) => opts.map((o) => [o.value, o.textContent.trim()])),
    [
      ['system', '跟随系统'],
      ['light', '白天'],
      ['dark', '夜间'],
    ]
  )
  assert.equal(await select.inputValue(), 'system')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.locator('meta[name="theme-color"]').getAttribute('content'), '#191a17')

  assert.equal(await p.locator('header .brand').getAttribute('href'), './')
  assert.equal(await p.locator('header nav a', { hasText: '连续逛' }).getAttribute('href'), 'library/index.html#flow=1')
  assert.equal(await p.locator('header nav a', { hasText: '选刊' }).getAttribute('href'), 'index.html')
  assert.equal(await p.locator('header nav a', { hasText: '网站库' }).getAttribute('href'), 'library/')
  assert.equal(await p.locator('header nav a', { hasText: '大学圈' }).getAttribute('href'), 'library/index.html#circles')
  assert.equal(await p.locator('header nav a', { hasText: '朋友' }).getAttribute('href'), 'community.html')

  await select.selectOption('light')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'light')
  assert.equal(await p.evaluate(() => localStorage.getItem('webshow.appearance')), 'light')
  assert.equal(await p.locator('meta[name="theme-color"]').getAttribute('content'), '#f5f2ea')

  await p.reload()
  assert.equal(await select.inputValue(), 'light')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'light')

  await select.selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.evaluate(() => localStorage.getItem('webshow.appearance')), 'dark')

  await select.selectOption('system')
  assert.equal(await p.evaluate(() => localStorage.getItem('webshow.appearance')), 'system')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')

  for (const width of [320, 390, 768, 1280, 1707]) {
    await p.setViewportSize({ width, height: 860 })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `宽度 ${width}px 发生横向溢出`
    )
  }
})

test('朋友页 · 嵌入模式隐藏顶层导航和外观控件，不破坏评论通信', async (t) => {
  const { p } = await setup(t, 'light')
  await p.goto(base + 'community.html')
  await p.evaluate(() => localStorage.setItem('webshow.appearance', 'dark'))

  await p.goto(base + 'library/')
  await p.locator('#open[href]').waitFor()
  await p.locator('.gh-comments').click()
  const frame = p.frameLocator('.thread-frame')
  await frame.locator('.giscus-frame').waitFor({ state: 'visible' })
  assert.equal(await frame.locator('header').isVisible(), false)
  assert.equal(await frame.locator('select[data-appearance]').isVisible(), false)
  assert.equal(
    await frame.locator(':root').evaluate((root) => root.dataset.theme),
    'dark'
  )
})
