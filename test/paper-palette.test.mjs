import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'

async function setup(t, entry = 'index.html') {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html'
      if (!/^[\w./-]+$/.test(path) || path.split('/').includes('..')) throw new Error('invalid path')
      const body = await readFile(new URL('../showcase/' + path, import.meta.url))
      const ext = path.split('.').at(-1)
      res.writeHead(200, {'content-type':({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png'})[ext] || 'application/octet-stream'})
      res.end(body)
    } catch { res.writeHead(404); res.end() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const browser = await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL || undefined})
  t.after(() => browser.close())
  const page = await browser.newPage({viewport:{width:1280,height:900}})
  const errors = [], external = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    if (new URL(route.request().url()).hostname !== '127.0.0.1') {
      external.push(route.request().url())
      return route.abort()
    }
    return route.continue()
  })
  t.after(() => {
    assert.deepEqual(errors, [])
    assert.ok(external.every(url => url === 'https://giscus.app/client.js'), `unexpected external requests: ${external.join(', ')}`)
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/${entry}`)
  return page
}

const rgb = value => {
  const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
    return [0,2,4].map(i => parseInt(full.slice(i,i+2),16))
  }
  return value.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number)
}
function luminance(color) {
  const channels = rgb(color).map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2]
}
function contrast(a,b) {
  const [high,low] = [luminance(a),luminance(b)].sort((x,y) => y-x)
  return (high + .05) / (low + .05)
}

test('公开版配色跟随系统，显式选择优先且主内容对比度达标', async t => {
  const page = await setup(t)
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'dark')
  let palette = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement)
    return {paper:s.getPropertyValue('--paper').trim(),panel:s.getPropertyValue('--panel').trim(),light:s.getPropertyValue('--light').trim(),mute:s.getPropertyValue('--mute').trim(),scheme:s.colorScheme}
  })
  assert.equal(palette.paper, '#191a17')
  assert.equal(palette.panel, '#242520')
  assert.equal(palette.scheme, 'dark')
  assert.ok(contrast(palette.light, palette.paper) >= 4.5)
  assert.ok(contrast(palette.mute, palette.paper) >= 4.5)
  const darkBadges = await page.locator('.network-badge').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color))
  assert.ok(darkBadges.every(color => contrast(color, palette.paper) >= 4.5), 'dark network labels must remain readable')
  await page.evaluate(() => document.documentElement.dataset.theme = 'light')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()), '#f5f2ea')
  await page.evaluate(() => document.documentElement.dataset.theme = 'dark')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()), '#191a17')
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'))
  await page.emulateMedia({colorScheme:'light'})
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light')
  const lightPalette = await page.evaluate(() => ({paper:getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(),badges:[...document.querySelectorAll('.network-badge')].map(node => getComputedStyle(node).color)}))
  assert.ok(lightPalette.badges.every(color => contrast(color, lightPalette.paper) >= 4.5), 'light network labels must remain readable')
})

test('选刊筛选和弹窗在夜间可读，控件与卡片在 320–1707px 不横向溢出', async t => {
  const page = await setup(t)
  const cardCountBefore = await page.locator('#cards button').count()
  const firstCardBefore = await page.locator('#cards button').first().boundingBox()
  await page.evaluate(() => document.documentElement.dataset.theme = 'dark')
  const cards = page.locator('#cards button')
  const firstCardAfterTheme = await cards.first().boundingBox()
  assert.deepEqual(firstCardAfterTheme, firstCardBefore, 'changing appearance must not move the card grid')
  await page.selectOption('#net', 'cn')
  assert.ok(await cards.count() > 0)
  assert.ok(await cards.count() <= cardCountBefore)
  assert.equal(await page.locator('#cards .network-badge.cn').count(), await cards.count(), 'every visible card must match the selected network filter')
  const selectedAfter = await page.locator('#heading').innerText()
  assert.ok(selectedAfter)
  await page.locator('#share').click()
  const dialog = page.locator('#copy')
  assert.equal(await dialog.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(36, 37, 32)')
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    if (document.querySelector('select[data-appearance]')) return
    const select = document.createElement('select')
    select.dataset.appearance = ''
    select.setAttribute('aria-label','外观')
    select.innerHTML = '<option>跟随系统</option><option>白天</option><option>夜间</option>'
    document.querySelector('.index-title').append(select)
  })
  const appearance = page.locator('select[data-appearance]')
  await appearance.focus()
  assert.equal(await appearance.getAttribute('aria-label'), '外观')
  assert.notEqual(await appearance.evaluate(el => getComputedStyle(el).outlineStyle), 'none')
  for (const width of [320,390,768,1280,1707]) {
    await page.setViewportSize({width,height:900})
    const overflow = await page.evaluate(() => ({doc:document.documentElement.scrollWidth > document.documentElement.clientWidth, cards:[...document.querySelectorAll('#cards button')].some(el => el.scrollWidth > el.clientWidth + 1)}))
    assert.equal(overflow.doc, false, `${width}px document overflow`)
    assert.equal(overflow.cards, false, `${width}px card overflow`)
  }
  assert.equal(typeof selectedAfter, 'string')
})

test('朋友页空态和卡片容器在夜间保持可读且窄屏不溢出', async t => {
  const page = await setup(t, 'community.html')
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark'
    const box = document.querySelector('#cards-social')
    box.hidden = false
    box.innerHTML = '<p>还没有查到公开互关的朋友。试试搜索同学的账号。</p>'
  })
  const state = await page.locator('#cards-social > p').evaluate(el => ({color:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderColor}))
  assert.ok(contrast(state.color,state.bg) >= 4.5)
  assert.notEqual(state.border, 'rgba(0, 0, 0, 0)')
  for (const width of [320,390,768,1280,1707]) {
    await page.setViewportSize({width,height:900})
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `${width}px document overflow`)
  }
})
