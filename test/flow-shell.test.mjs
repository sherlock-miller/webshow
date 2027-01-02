import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { fixture } from './live-helper.mjs'

const publicIndex = new URL('../showcase/library/index.html', import.meta.url).href

async function launchBrowser(t, colorScheme = 'light') {
  const b = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const context = await b.newContext({ viewport: { width: 1280, height: 860 }, colorScheme, hasTouch: true })
  const p = await context.newPage()
  p.setDefaultTimeout(12000)
  const errors = []
  const external = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (req) => {
    if (req.url().startsWith('https://')) external.push(req.url())
  })
  t.after(async () => {
    await b.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  })
  return p
}

test('公开静态版 · 连续逛与列表共享外观控件，切站改外观不丢失进度且无账号入口泄漏', async (t) => {
  const p = await launchBrowser(t, 'light')
  await p.goto(publicIndex + '#flow=1')
  await p.locator('#flowBar').waitFor({ state: 'visible' })

  assert.equal(await p.locator('#accountNav a').count(), 0)
  assert.equal(await p.locator('#flowAppearance').isVisible(), true)
  assert.equal(await p.locator('#libraryAppearance').isVisible(), false)
  assert.equal(await p.locator('#flowAppearance').getAttribute('aria-label'), '外观')

  const firstUrl = await p.locator('#open').getAttribute('href')
  await p.locator('#nextSite').click()
  const secondUrl = await p.locator('#open').getAttribute('href')
  assert.notEqual(secondUrl, firstUrl)

  await p.locator('#flowAppearance').selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.evaluate(() => localStorage.getItem('webshow.appearance')), 'dark')
  assert.equal(await p.locator('#open').getAttribute('href'), secondUrl)

  await p.locator('#backSite').click()
  assert.equal(await p.locator('#open').getAttribute('href'), firstUrl)
  await p.locator('#nextSite').click()
  assert.equal(await p.locator('#open').getAttribute('href'), secondUrl)

  await p.locator('#exitFlow').click()
  await p.locator('#browse').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#libraryAppearance').isVisible(), true)
  assert.equal(await p.locator('#flowAppearance').isVisible(), false)
  assert.equal(await p.locator('#libraryAppearance').inputValue(), 'dark')

  for (const [width, height] of [
    [320, 568],
    [390, 640],
    [768, 700],
    [1280, 620],
    [1707, 860],
  ]) {
    await p.setViewportSize({ width, height })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `列表模式 ${width}x${height} 横向溢出`
    )
  }
})

test('账号版 · 连续逛与目录注入账号导航、同步外观与云收藏且短屏无溢出', async (t) => {
  const { origin, account } = await fixture(t)
  const reader = await account('连续逛读者')
  const p = await launchBrowser(t, 'light')
  const [name, value] = reader.state.cookie.split('=')
  await p.context().addCookies([{ name, value, url: origin }])

  const sessionReady = p.waitForResponse((r) => r.url().endsWith('/api/session') && r.status() === 200)
  await p.goto(origin + '/showcase/library/index.html#flow=1')
  await sessionReady
  await p.locator('#flowBar').waitFor({ state: 'visible' })

  const navLinks = await p.locator('#accountNav a').evaluateAll((els) =>
    els.map((a) => [a.textContent.trim(), a.getAttribute('href')])
  )
  assert.deepEqual(navLinks, [
    ['发现', '/#discover'],
    ['收藏', '/#saved'],
    ['投稿', '/#studio'],
    ['发现页账号', '/#discover'],
  ])
  assert.equal(await p.locator('#accountNav a[href*="#account"]').count(), 0)

  const firstUrl = await p.locator('#open').getAttribute('href')
  await p.locator('#nextSite').click()
  const secondUrl = await p.locator('#open').getAttribute('href')
  assert.notEqual(secondUrl, firstUrl)

  await p.locator('#flowAppearance').selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.locator('#open').getAttribute('href'), secondUrl)

  await p.locator('#bookmark').click()
  await p.locator('#bookmark[aria-pressed="true"]').waitFor({ state: 'visible' })

  for (const [width, height] of [
    [320, 568],
    [390, 640],
    [768, 700],
    [1280, 500],
    [1707, 860],
  ]) {
    await p.setViewportSize({ width, height })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `账号版连续逛 ${width}x${height} 横向溢出`
    )
  }

  await p.locator('#exitFlow').click()
  await p.locator('#browse').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#libraryAppearance').isVisible(), true)
  assert.equal(await p.locator('#flowAppearance').isVisible(), false)
  assert.equal(await p.locator('#libraryAppearance').inputValue(), 'dark')

  // 选刊页在账号版也有明确发现入口
  await p.goto(origin + '/showcase/index.html')
  await p.locator('header nav a[href="/#discover"]').waitFor({ state: 'visible' })
  assert.equal(await p.locator('header nav a[href="/#discover"]').textContent(), '发现')
})
