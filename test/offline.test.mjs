import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { catalog } from '../catalog.mjs'
import { buildHTML } from '../scripts/export-html.mjs'
import { verifySearch, verifyShuffle, verifyTopics } from './discovery.mjs'
import { verifyTransient } from './inspection.mjs'

test('单文件离线打开、体验五个作品、巡检暂停与恢复', { timeout: 45000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'Webshow 离线测试-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'Webshow 演示.html')
  const delivery = await readFile(new URL('../Webshow.html', import.meta.url), 'utf8')
  assert.ok(delivery === await buildHTML(), '请运行 npm run export:html 重新生成 Webshow.html')
  await writeFile(file, delivery, 'utf8')

  const channel = process.env.WEBSHOW_BROWSER_CHANNEL
  const browser = await chromium.launch(channel ? { channel } : {})
  t.after(() => browser.close())
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' })
  context.setDefaultTimeout(6000)
  const requests = []
  const errors = []
  context.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url())
  })
  context.on('weberror', (event) => errors.push(event.error().message))
  const page = await context.newPage()
  await page.goto(pathToFileURL(file).href)
  assert.equal(await page.getByRole('link', { name: '下载离线版' }).count(), 0)
  const preview = page.frameLocator('#frame-wrap:not([aria-busy]) iframe')
  const click = (id) => page.locator('#' + id).click()
  const filter = (name) => page.locator('#filters').getByRole('button', { name, exact: true }).click()
  const checkSize = async (target) => {
    await target.getByLabel('宽度（像素）').fill('1200')
    await target.getByRole('button', { name: '4:3', exact: true }).click()
    await target.getByText('1200 × 900 px', { exact: true }).waitFor()
  }

  await click('guide-open')
  await page.getByRole('dialog').getByRole('button', { name: '继续体验' }).click()
  await preview.getByLabel('公转速度').press('End')
  await preview.getByText('2.0×', { exact: true }).waitFor()
  await filter('课程笔记')
  await preview.getByRole('button', { name: '采样' }).click()
  await preview.getByText('采样定理', { exact: true }).waitFor()
  await filter('互动创意')
  await preview.getByRole('button', { name: '第 1 扇窗' }).click()
  await preview.getByText('已点亮 1 扇窗', { exact: true }).waitFor()
  await filter('实用工具')
  await preview.getByLabel('HEX 色值').fill('#34D399')
  await preview.getByRole('button', { name: '转换' }).click()
  await preview.getByText('rgb(52, 211, 153)', { exact: true }).waitFor()
  await click('shuffle')
  await checkSize(preview)
  await click('save')
  await filter('收藏')
  assert.equal(await page.locator('#position').textContent(), '1 / 1')
  const [popup] = await Promise.all([page.waitForEvent('popup'), click('open-site')])
  await checkSize(popup)
  assert.match(popup.url(), /^blob:/)
  await popup.close()

  const health = page.locator('#health .health-row').filter({ hasText: '画幅换算器' })
  const status = (name) => health.getByText(name, { exact: true }).waitFor()
  await click('audit-tab')
  await page.locator('#demo-select').selectOption('aspect')
  await verifyTransient(page, '画幅换算器')
  await click('break')
  await click('scan')
  await status('已暂停')
  await click('discover-tab')
  await page.locator('#empty').waitFor()
  assert.equal(await page.locator('#frame-wrap iframe').count(), 0)
  await page.getByRole('button', { name: '主题合集' }).click()
  await page.getByRole('button', { name: /设计工具箱/ }).getByText('1 个作品').waitFor()
  await page.keyboard.press('Escape')
  await click('audit-tab')
  await click('fix')
  await click('scan')
  await status('复检通过 · 待恢复')
  await click('restore')
  await status('推荐中')
  await click('discover-tab')
  await checkSize(preview)
  await page.locator('#search').fill('没有这件作品')
  await click('reset')
  await page.locator('#search').fill('轨道')
  await preview.getByLabel('公转速度').waitFor()
  await page.setViewportSize({ width: 320, height: 680 })
  await click('guide-open')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.keyboard.press('Escape')
  await verifySearch(page)
  await verifyTopics(page, catalog.length)
  await t.test('离线版手动浏览和随机切换共用本轮记录', () => verifyShuffle(page))
  assert.deepEqual(requests, [], '离线演示不应请求本机服务或网络资源')
  assert.deepEqual(errors, [])
})
