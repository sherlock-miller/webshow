import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright'
import { fixture } from './live-helper.mjs'

const rgb = (value) => value.match(/\d+/g).slice(0, 3).map(Number)
const luminance = (value) => {
  const [r, g, b] = rgb(value).map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (foreground, background) => {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

test('账号版纸色、夜间配色、系统兜底和弹窗表单对比', async (t) => {
  const { origin } = await fixture(t)
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const errors = []
  const external = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  })

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (new URL(request.url()).protocol === 'https:') external.push(request.url())
  })
  await page.goto(origin + '/#discover')
  await page.locator('#name').waitFor({ state: 'visible' })
  const colors = () => page.evaluate(() => {
    const style = (selector) => getComputedStyle(document.querySelector(selector))
    return {
      paper: getComputedStyle(document.documentElement).backgroundColor,
      text: style('#description').color,
      panel: style('#feature').backgroundColor,
      dialog: style('dialog').backgroundColor,
      input: document.querySelector('dialog input') ? style('dialog input').backgroundColor : null,
      danger: style('.error').color,
      foreground: getComputedStyle(document.documentElement).color,
    }
  })
  const light = await colors()
  assert.equal(light.paper, 'rgb(245, 242, 234)')
  assert.equal(light.panel, 'rgb(255, 253, 247)')

  await page.locator('#account').click()
  await page.locator('dialog input[name="name"]').fill('配色保留输入')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  const dark = await colors()
  assert.equal(dark.paper, 'rgb(25, 26, 23)')
  assert.equal(dark.panel, 'rgb(36, 37, 32)')
  assert.equal(dark.dialog, dark.panel)
  assert.equal(dark.input, dark.paper)
  assert.ok(contrast(dark.text, dark.panel) >= 4.5)
  assert.ok(contrast(dark.danger, dark.panel) >= 4.5)
  assert.equal(await page.locator('dialog input[name="name"]').inputValue(), '配色保留输入')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark')
  await page.keyboard.press('Tab')
  assert.ok(await page.locator(':focus-visible').count())

  for (const width of [320, 390, 768, 1280, 1707]) {
    await page.setViewportSize({ width, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `横向溢出：${width}px`)
  }

  const fallbackContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    javaScriptEnabled: false,
  })
  const fallback = await fallbackContext.newPage()
  await fallback.emulateMedia({ colorScheme: 'dark' })
  await fallback.goto(origin)
  assert.equal(await fallback.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(25, 26, 23)')
  assert.equal(await fallback.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark')
})
