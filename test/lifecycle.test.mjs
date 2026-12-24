import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { catalog } from '../catalog.mjs'
import { verifyDiscovery, verifySearch, verifyTopics } from './discovery.mjs'
import { verifyAspectLifecycle, verifyFailedRetry, verifyTransient } from './inspection.mjs'

async function availablePort() {
  const socket = createServer()
  await new Promise((resolve, reject) => {
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', resolve)
  })
  const { port } = socket.address()
  await new Promise((resolve) => socket.close(resolve))
  return port
}

async function waitFor(check, message) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return
    await delay(100)
  }
  assert.fail(message)
}

test('发现作品、直达原站、巡检暂停与复审恢复', { timeout: 70000 }, async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'webshow-audit-test-'))
  const appPort = await availablePort()
  const authorPort = await availablePort()
  const appOrigin = `http://127.0.0.1:${appPort}`
  const server = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, WEBSHOW_PORT: appPort, WEBSHOW_AUTHOR_PORT: authorPort,
      WEBSHOW_DATA_DIR: dataDir, WEBSHOW_SCAN_MS: '0' },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let errors = ''
  server.stderr.on('data', (chunk) => { errors += chunk })
  const closed = new Promise((resolve) => server.once('close', resolve))
  const feed = async () => (await (await fetch(appOrigin + '/api/feed')).json()).sites
  const orbitStatus = async () => (await (await fetch(appOrigin + '/api/audit')).json())
    .sites.find(({ id }) => id === 'orbit').status
  let browser
  try {
    await waitFor(async () => {
      try { return (await feed()).length === catalog.length } catch { return false }
    }, '所有样例应通过首次真实浏览器巡检')
    const channel = process.env.WEBSHOW_BROWSER_CHANNEL
    browser = await chromium.launch(channel ? { channel } : {})
    const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    const page = await browser.newPage(mobile)
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.goto(appOrigin)
    const open = page.getByRole('link', { name: '打开作者原站', exact: true })
    const orbit = page.getByRole('heading', { name: '轨道实验室', exact: true })
    await orbit.waitFor()
    const [origin] = await Promise.all([page.waitForEvent('popup'), open.click()])
    await origin.getByLabel('公转速度').waitFor()
    assert.equal(origin.url(), `http://127.0.0.1:${authorPort}/orbit`)
    await origin.close()
    await page.getByRole('button', { name: '下一个作品' }).click()
    await page.getByRole('heading', { name: '信号与系统笔记', exact: true }).waitFor()
    await page.getByRole('button', { name: '巡检台' }).click()
    const scan = page.getByRole('button', { name: '立即巡检' })
    await t.test('临时断连自动重试，核心操作通过时不中断推荐', () => verifyTransient(page, '轨道实验室'))
    await page.getByRole('button', { name: '发布故障更新' }).click()
    await page.getByText('原站 v2 · 滑块故障').waitFor()
    assert.equal(await orbitStatus(), 'active', '作者发布与平台巡检分开')
    await scan.click()
    await page.getByText('已暂停', { exact: true }).waitFor()
    assert.equal(await orbitStatus(), 'paused')
    assert.equal((await feed()).some(({ id }) => id === 'orbit'), false)
    await page.getByRole('button', { name: '发现', exact: true }).click()
    await page.getByRole('searchbox', { name: '搜索网站' }).fill('轨道')
    await page.getByText('没有符合条件的作品。').waitFor()
    assert.equal(await page.locator('iframe').count(), 0)
    await page.getByRole('button', { name: '主题合集' }).click()
    await page.getByRole('button', { name: /夜空漫游/ }).getByText('1 个作品').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '巡检台' }).click()
    await page.getByRole('button', { name: '发布修复' }).click()
    await page.getByText('原站 v3 · 功能正常').waitFor()
    const earlyRestore = await fetch(appOrigin + '/api/audit/orbit/restore?revision=3', { method: 'POST', headers: { Origin: appOrigin } })
    assert.equal(earlyRestore.status, 409)
    await scan.click()
    await page.getByText('复检通过 · 待恢复', { exact: true }).waitFor()
    assert.equal((await feed()).length, catalog.length - 1)
    await page.getByRole('button', { name: '确认恢复推荐' }).click()
    await waitFor(async () => (await feed()).length === catalog.length, '恢复后所有作品重新可见')
    await page.getByRole('button', { name: '发现', exact: true }).click()
    await orbit.waitFor()
    await t.test('画幅换算器故障暂停、旧版复检失效与新版恢复', () =>
      verifyAspectLifecycle({ page, appOrigin, authorPort, feed }))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await t.test('触屏切换、筛选与随机发现、原站往返和刷新恢复', async () => {
      const reader = await browser.newPage(mobile)
      reader.on('pageerror', (error) => pageErrors.push(error.message))
      reader.setDefaultTimeout(5000)
      await reader.goto(appOrigin)
      await verifyDiscovery({ page: reader, authorPort })
      await verifySearch(reader)
      await verifyTopics(reader)
    })
    await t.test('断连后重新访问仍有功能故障时暂停分发，保留两次检查的原因', () =>
      verifyFailedRetry({ appOrigin, feed }))
    assert.deepEqual(pageErrors, [])
  } catch (error) {
    if (errors) console.error(errors)
    throw error
  } finally {
    await browser?.close()
    server.kill()
    await closed
    await rm(dataDir, { recursive: true, force: true })
  }
})
