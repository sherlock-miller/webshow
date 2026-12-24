import assert from 'node:assert/strict'

// Send touch input through Chrome so scrolling and pointer cancellation are exercised.
async function swipe(page, selector, dx, dy) {
  const box = await page.locator(selector).boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const session = await page.context().newCDPSession(page)
  try {
    const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', [{ x, y }])
    await touch('touchMove', [{ x: x + dx, y: y + dy }])
    await touch('touchEnd', [])
  } finally {
    await session.detach()
  }
}

export async function verifyDiscovery({ page, authorPort }) {
  const title = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
  const filter = (name) => page.locator('#filters').getByRole('button', { name, exact: true })
  await title('轨道实验室')
  await swipe(page, '.browser-bar', 90, 15)
  assert.equal(await page.locator('#work-name').textContent(), '轨道实验室')
  await swipe(page, '.progress', 5, -95)
  await title('信号与系统笔记')
  const notes = page.frameLocator('iframe')
  await notes.getByRole('button', { name: '采样' }).tap()
  await notes.getByText('采样定理', { exact: true }).waitFor()
  await swipe(page, 'iframe', 0, -75)
  assert.equal(await page.locator('#work-name').textContent(), '信号与系统笔记')
  await swipe(page, '.browser-bar', 0, 90)
  await title('轨道实验室')

  await filter('实用工具').tap()
  await page.locator('#search').fill('输入')
  await title('色值工坊')
  await page.locator('#shuffle').tap()
  await title('画幅换算器')
  await page.locator('#save').tap()
  await page.evaluate(() => window.scrollTo(0, 70))
  const scrollY = await page.evaluate(() => window.scrollY)
  assert.ok(scrollY > 0)
  const [origin] = await Promise.all([page.waitForEvent('popup'), page.locator('#open-site').tap()])
  await origin.getByLabel('宽度（像素）').waitFor()
  assert.equal(origin.url(), `http://127.0.0.1:${authorPort}/aspect`)
  await origin.close()
  await page.reload()
  await title('画幅换算器')
  assert.equal(await page.locator('#search').inputValue(), '输入')
  assert.equal(await filter('实用工具').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('#position').textContent(), '2 / 2')
  assert.equal(await page.evaluate(() => window.scrollY), scrollY)
  await filter('收藏').tap()
  assert.equal(await page.locator('#shuffle').isDisabled(), true)
  await page.locator('#save').tap()
  await page.locator('#reset').tap()
  assert.equal(await page.locator('#search').inputValue(), '')
  assert.equal(await filter('全部').getAttribute('aria-pressed'), 'true')
  for (const [width, height] of [[320, 640], [375, 812], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
}
