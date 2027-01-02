import assert from 'node:assert/strict'

export async function verifyTopics(page, totalWorks) {
  const open = page.getByRole('button', { name: '主题合集', exact: true })
  const dialog = page.getByRole('dialog', { name: '主题合集' })
  const topic = (name) => dialog.getByRole('button', { name: new RegExp(name) })
  const title = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
  const active = page.getByRole('heading', { name: /夜空漫游/ })
  await page.getByRole('searchbox').fill('笔记')
  await open.click()
  await topic('动手学科学').getByText('2 个作品').waitFor()
  await topic('设计工具箱').getByText('2 个作品').waitFor()
  await topic('夜空漫游').click()
  await active.waitFor()
  await title('轨道实验室')
  assert.equal(await page.getByRole('searchbox').inputValue(), '')
  assert.equal(await page.locator('#position').textContent(), '1 / 2')
  await page.getByRole('button', { name: '随机看看' }).click()
  await title('深夜点灯')
  await page.reload()
  await active.waitFor()
  await title('深夜点灯')
  await page.getByRole('searchbox').fill('画幅')
  await page.getByText('没有符合条件的作品。').waitFor()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await title('深夜点灯')
  assert.equal(await open.getAttribute('aria-pressed'), 'false')
  await page.getByRole('searchbox').fill('设计工具箱 ＲＧＢ')
  await title('色值工坊')
  await open.click()
  await topic('动手学科学').click()
  await title('轨道实验室')
  await page.getByRole('button', { name: '下一个作品' }).click()
  await title('信号与系统笔记')
  await page.getByRole('button', { name: '全部', exact: true }).click()
  assert.equal(await page.locator('#position').textContent(), `2 / ${totalWorks}`)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width)
  await verifyShuffle(page, totalWorks)
}

async function verifyShuffle(page, totalWorks) {
  const order = await page.evaluate((count) => {
    const random = Math.random
    const position = () => document.getElementById('position').textContent
    const visits = [position()]
    try {
      // Prefer the first candidate, then try to repeat the last item at the boundary.
      Math.random = () => visits.length === count ? 0.999 : 0
      while (visits.length < 2 * count) {
        document.getElementById('shuffle').click()
        visits.push(position())
        // Re-render the same results without changing the visible set.
        document.getElementById('search').dispatchEvent(new Event('input'))
      }
      return visits
    } finally {
      Math.random = random
    }
  }, totalWorks)
  assert.equal(new Set(order.slice(0, totalWorks)).size, totalWorks, order.join(' → '))
  assert.notEqual(order[totalWorks], order[totalWorks - 1])
  assert.equal(new Set(order.slice(totalWorks)).size, totalWorks)
}

export async function verifySearch(page) {
  const search = page.getByRole('searchbox', { name: '搜索网站' })
  const title = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
  await search.fill('  ｐＡＬＥＴＴＥ　色值   ｒｇｂ  ')
  await title('色值工坊')
  assert.equal(await page.locator('#position').textContent(), '1 / 1')
  assert.equal(await page.locator('#shuffle').isDisabled(), true)
  await search.fill('１２００  ４：３ 方格纸')
  await title('画幅换算器')
  await search.fill('手机 课程笔记 采样')
  await title('信号与系统笔记')
  await search.fill('笔记 公转')
  await page.getByText('没有符合条件的作品。').waitFor()
  assert.equal(await page.locator('#shuffle').isDisabled(), true)
  await page.getByRole('button', { name: '清除筛选' }).click()
  assert.equal(await search.inputValue(), '')
  await page.evaluate(() => localStorage.setItem('webshow-saved', '{'))
  await page.reload()
  await title('信号与系统笔记')
  assert.equal(await page.locator('#save').getAttribute('aria-pressed'), 'false')
  await page.locator('#save').click()
  await page.reload()
  await title('信号与系统笔记')
  assert.equal(await page.locator('#save').getAttribute('aria-pressed'), 'true')
}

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
  await filter('实用工具').tap()
  await filter('实用工具').and(page.locator('[aria-pressed=true]')).waitFor()
  await title('色值工坊')
  await filter('全部').click()
  await page.locator('#tiles').getByRole('button', { name: /轨道实验室/ }).click()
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

  // A synthetic swipe may suppress the next touch click while Chrome settles.
  await filter('实用工具').click()
  await filter('实用工具').and(page.locator('[aria-pressed=true]')).waitFor()
  await page.locator('#search').fill('输入')
  await title('色值工坊')
  await page.locator('#shuffle').click()
  await title('画幅换算器')
  await page.locator('#save').click()
  await page.evaluate(() => window.scrollTo(0, 70))
  const scrollY = await page.evaluate(() => window.scrollY)
  assert.ok(scrollY > 0)
  const [origin] = await Promise.all([page.waitForEvent('popup'), page.locator('#open-site').click()])
  await origin.getByLabel('宽度（像素）').waitFor()
  assert.equal(origin.url(), `http://127.0.0.1:${authorPort}/aspect`)
  await origin.close()
  await page.reload()
  await title('画幅换算器')
  assert.equal(await page.locator('#search').inputValue(), '输入')
  assert.equal(await filter('实用工具').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('#position').textContent(), '2 / 2')
  assert.equal(await page.evaluate(() => window.scrollY), scrollY)
  await filter('收藏').click()
  assert.equal(await page.locator('#shuffle').isDisabled(), true)
  await page.locator('#save').click()
  await page.locator('#reset').click()
  assert.equal(await page.locator('#search').inputValue(), '')
  assert.equal(await filter('全部').getAttribute('aria-pressed'), 'true')
  for (const [width, height] of [[320, 640], [375, 812], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
}
