import assert from 'node:assert/strict'

export async function verifyTransient(page, name) {
  const health = page.locator('#health .health-row').filter({ hasText: name })
  const log = page.locator('#log li').filter({ hasText: name })
  await page.getByRole('button', { name: '模拟短暂断连' }).click()
  await log.filter({ hasText: '重试通过' }).filter({ hasText: '503' }).waitFor({ timeout: 5000 })
  assert.equal(await log.filter({ hasText: '暂停分发' }).count(), 0)
  await health.getByText('推荐中', { exact: true }).waitFor()
  await health.getByText(/已查 v1 /).waitFor()
}

export async function verifyFailedRetry({ appOrigin, feed }) {
  const post = (path) => fetch(appOrigin + path, { method: 'POST', headers: { Origin: appOrigin } })
  assert.equal((await post('/api/demo/unknown/transient')).status, 404)
  assert.equal((await post('/api/demo/orbit/break')).status, 200)
  assert.equal((await post('/api/demo/orbit/transient')).status, 200)
  const { sites, events } = await (await fetch(appOrigin + '/api/audit')).json()
  const item = sites.find((site) => site.id === 'orbit')
  assert.equal(item.status, 'paused')
  assert.equal(item.revision, 4)
  assert.equal(item.checked_revision, 4)
  assert.match(item.reason, /核心功能未通过/)
  const latest = events.find((event) => event.site_id === 'orbit')
  assert.equal(latest.action, '暂停分发')
  assert.match(latest.detail, /503.*重试.*核心功能未通过/)
  assert.equal((await feed()).some((site) => site.id === 'orbit'), false)
}

export async function verifyAspectLifecycle({ page, appOrigin, authorPort, feed }) {
  const name = '画幅换算器'
  const url = `http://127.0.0.1:${authorPort}/aspect`
  const listed = async () => (await feed()).find(({ id }) => id === 'aspect')
  const health = page.locator('#health .health-row').filter({ hasText: name })
  const status = (text) => health.getByText(text, { exact: true }).waitFor()
  const heading = page.getByRole('heading', { name, exact: true })

  async function publish(action, version) {
    await page.locator(action).click()
    await page.locator('#demo-version').filter({ hasText: `v${version}` }).waitFor()
  }

  async function verifyConversion(working) {
    const [origin] = await Promise.all([page.waitForEvent('popup'), page.locator('#open-site').click()])
    try {
      await origin.getByLabel('宽度（像素）').fill('1200')
      assert.equal(origin.url(), url)
      await origin.getByRole('button', { name: '4:3', exact: true }).click()
      assert.equal(await origin.getByText('1200 × 900 px', { exact: true }).isVisible(), working)
    } finally {
      await origin.close()
    }
  }

  await page.locator('#search').fill(name)
  await heading.waitFor()
  await page.locator('#save').click()
  const preview = page.frameLocator('#frame-wrap:not([aria-busy]) iframe')
  await preview.getByLabel('宽度（像素）').fill('800')
  await preview.getByText('800 × 450 px', { exact: true }).waitFor()
  await page.locator('#audit-tab').click()
  await page.locator('#demo-select').selectOption('aspect')
  await publish('#break', 2)
  await page.locator('#discover-tab').click()
  await preview.getByText('1920 × 1080 px', { exact: true }).waitFor()
  await preview.getByLabel('宽度（像素）').fill('1200')
  await preview.getByRole('button', { name: '4:3', exact: true }).click()
  assert.equal(await preview.getByText('1920 × 1080 px', { exact: true }).isVisible(), true)
  await verifyConversion(false)

  await page.locator('#audit-tab').click()
  await page.locator('#scan').click()
  await status('已暂停')
  assert.equal(await listed(), undefined)
  assert.equal((await fetch(url)).status, 200, '暂停推荐后作者原站仍可访问')
  await page.locator('#discover-tab').click()
  await page.getByText('没有符合条件的作品。').waitFor()
  assert.equal(await page.locator('iframe').count(), 0)
  await page.locator('#filters').getByRole('button', { name: '收藏' }).click()
  assert.equal(await page.locator('#feature').isVisible(), false)
  assert.equal(await page.locator('#shuffle').isDisabled(), true)

  await page.locator('#audit-tab').click()
  await publish('#fix', 3)
  await page.locator('#scan').click()
  await status('复检通过 · 待恢复')
  assert.equal(await listed(), undefined)
  await publish('#break', 4)
  const restoreOldVersion = () => fetch(appOrigin + '/api/audit/aspect/restore?revision=3', {
    method: 'POST', headers: { Origin: appOrigin },
  })
  assert.equal((await restoreOldVersion()).status, 409, 'v3 的复检结果不能恢复 v4')
  assert.equal(await listed(), undefined)

  await publish('#fix', 5)
  await page.locator('#scan').click()
  await status('复检通过 · 待恢复')
  assert.equal((await restoreOldVersion()).status, 409, '旧页面上的 v3 确认不能放行已复检的 v5')
  assert.equal(await listed(), undefined)
  await page.locator('#restore').click()
  await status('推荐中')
  assert.equal((await listed())?.version, 5)
  await page.locator('#discover-tab').click()
  await heading.waitFor()
  assert.equal(await page.locator('#save').getAttribute('aria-pressed'), 'true')
  await verifyConversion(true)
}
