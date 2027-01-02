import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { chromium } from 'playwright'
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { coverFiles } from '../live/directory.mjs'
import { openDB } from '../live/db.mjs'
import { configFromEnv, start } from '../live/server.mjs'

const root = new URL('../showcase/', import.meta.url)
const index = new URL('index.html', root).href
const base = 'https://sherlock-miller.github.io/webshow/'

test('公开选刊仅含静态资源，分享图和页面使用相同站点', async () => {
  const names = (await readdir(root)).sort()
  if (names.includes('covers')) coverFiles()
  assert.deepEqual(names.filter((name) => name !== 'covers'),
    ['.nojekyll', 'app.js', 'comments.js', 'community.css', 'community.html', 'community.js', 'cover.png', 'covers-data.js', 'covers.js', 'index.html', 'languages.js', 'library', 'mark.svg', 'network-data.js', 'network.js', 'picks.js', 'prints.js', 'shell.js', 'style.css'])
  const html = await readFile(new URL('index.html', root), 'utf8')
  assert.ok(html.includes(base + 'cover.png'))
  assert.doesNotMatch(html, /<iframe|<base\b|<script [^>]*src="https?:|<img [^>]*src="https?:|http:\/\//i)
  assert.match(html, /<meta name="referrer" content="no-referrer">/)
})

async function setup(t) {
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  t.after(() => browser.close())
  const errors = []
  const requests = []
  const page = await browser.newPage({hasTouch:true})
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.context().route(/^https?:/, route => {
    requests.push(route.request().url())
    return route.abort()
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {value:undefined})
    Object.defineProperty(navigator, 'clipboard', {value:undefined})
  })
  t.after(() => { assert.deepEqual(errors, []); assert.deepEqual(requests, []) })
  return page
}

test('公开选刊只展示原站入口，浏览、筛选、分享和本机收藏不会请求第三方', async t => {
  const p = await setup(t)
  await p.goto(index)
  const cards = p.locator('#cards button')
  const url = () => p.locator('#visit').getAttribute('href')
  const entries = await p.evaluate(() => picks.filter(item => recent(item)))
  assert.ok(entries.length > 1, '需先复核选刊，更新有实测证据的日期')
  assert.equal(await cards.count(), entries.length)
  const latest = entries.map(entry => entry.checked).sort().at(-1).replaceAll('-', '.')
  assert.equal(await p.innerText('#dateline'), '公开选刊 · ' + entries.length + ' 件 · 最近核验 ' + latest)
  for (const prop of ['id','url']) assert.equal(new Set(entries.map(item => item[prop])).size, entries.length)
  for (const [n,entry] of entries.entries()) {
    const dest = new URL(entry.url)
    assert.equal(dest.protocol,'https:')
    assert.equal(dest.username + dest.password + dest.search, '')
    assert.match(entry.id,/^[a-z][a-z0-9-]*$/)
    assert.ok(entry.intro && entry.name && entry.task && entry.author)
    await cards.nth(n).click()
    assert.equal(await url(), entry.url)
    assert.equal(await p.locator('#visit').getAttribute('rel'),'noopener noreferrer external')
    assert.equal(await p.locator('#heading').innerText(), entry.title)
    assert.equal(await p.locator('#task').textContent(), '试一试' + entry.task)
    assert.equal(new URL(p.url()).hash, '#work-' + entry.id)
  }
  await p.goto(index + '#work-' + entries[0].id)
  await p.waitForFunction(id => document.querySelector('#visit').href === id, entries[0].url)
  await p.locator('#save').click()
  await p.reload()
  assert.equal(await p.locator('#save').getAttribute('aria-pressed'), 'true')
  await p.locator('#share').click()
  assert.equal(await p.locator('#link').inputValue(), base+'#work-'+entries[0].id)
  await p.keyboard.press('Escape')
  const seen = new Set([await url()])
  for (let i=1; i<entries.length; i++) { await p.locator('#shuffle').click(); seen.add(await url()) }
  assert.equal(seen.size, entries.length)
  await p.locator('#filters').getByText('收藏',{exact:true}).click()
  assert.equal(await cards.count(),1)
  assert.ok(await p.locator('#next').isDisabled())
  await p.locator('#save').click()
  assert.ok(await p.locator('#empty').isVisible())
  assert.equal(await url(),null)
  await p.locator('#filters').getByText('全部',{exact:true}).click()
  await p.keyboard.press('ArrowRight')
  assert.equal(await url(), entries[1].url)
  await p.keyboard.press('ArrowLeft')
  assert.equal(await url(), entries[0].url)
})

test('选刊 · 封面比例只用于题图，网络标签保持单行且不撑开卡片',async t=>{
  const p=await setup(t)
  await p.goto(index)
  for (const width of [1707,1280,768,390,320]) {
    await p.setViewportSize({width,height:900})
    const errors=await p.locator('#cards button').evaluateAll(tiles=>tiles.flatMap(tile=>{
      const image=tile.firstElementChild.getBoundingClientRect()
      const tag=tile.querySelector('.network-badge')
      const rect=tag.getBoundingClientRect()
      const line=parseFloat(getComputedStyle(tag).lineHeight)
      if (Math.abs(image.width/image.height-1.8)>.02 || !rect.height || rect.height>line+3 ||
          rect.width>86 || tag.scrollWidth>tag.clientWidth || tile.scrollWidth>tile.clientWidth+1)
        return [tile.innerText+' '+rect.width+'×'+rect.height]
      return []
    }))
    assert.deepEqual(errors.slice(0,2),[],width+'px')
  }
})

test('选刊 · 独立的网络筛选、原站分享和网站库跳转',async t=>{
  const p=await setup(t)
  await p.goto(index)
  await p.selectOption('#net','cn')
  await p.selectOption('#lang','中文')
  assert.ok(await p.evaluate(()=>items.length && items.every(s=>siteNetwork.status(s)==='cn' && s.languages.includes('中文'))))
  assert.match(await p.innerText('#host'),/大陆直连/)
  await p.reload()
  assert.equal(await p.inputValue('#net'),'cn')
  await p.click('#share')
  assert.match(await p.inputValue('#link'),/#work-[a-z0-9-]+$/)
  await p.keyboard.press('Escape')
  await p.click('.stream-link')
  await p.waitForSelector('body.flow #flowBar')
  assert.equal(await p.inputValue('#net'),'cn')
  assert.equal(await p.inputValue('#lang'),'中文')
  assert.equal(await p.evaluate(()=>siteNetwork.status(featured)),'cn')
})

test('选刊的站点语言与主题、收藏、换站和连续逛入口联动', async t => {
  const p = await setup(t)
  await p.goto(index)
  await p.selectOption('#lang','中文')
  const zh = await p.evaluate(()=>items.map(p=>p.id))
  assert.ok(zh.includes('pond') && !zh.includes('moon'))
  assert.equal(await p.locator('#cards button').count(),zh.length)
  assert.match(await p.innerText('#cards'),/英文（可选中文）/)
  assert.equal(new URLSearchParams(new URL(await p.locator('.stream-link').evaluate(a=>a.href)).hash.slice(1)).get('lang'),'中文')
  await p.locator('#filters').getByText('闯关',{exact:true}).click()
  assert.equal(await p.getAttribute('#visit','href'),'https://flexboxfroggy.com/')
  assert.ok(await p.isDisabled('#shuffle'))
  await p.click('#save')
  await p.locator('#filters').getByText('收藏',{exact:true}).click()
  await p.selectOption('#lang','英文')
  assert.equal(await p.locator('#cards button').count(),1)
  await p.selectOption('#lang','多语言')
  await p.reload()
  assert.equal(await p.inputValue('#lang'),'多语言')
  assert.equal(await p.getAttribute('#visit','href'),'https://flexboxfroggy.com/')
  await p.selectOption('#lang','日文')
  assert.match(await p.innerText('#kind'),/可选日文/)
  assert.match(await p.innerText('#cards'),/英文（可选日文）/)
  await p.click('#share')
  assert.equal(await p.inputValue('#link'),base+'#work-pond')
  await p.keyboard.press('Escape')
  await p.goto(index+'#work-moon')
  await p.waitForFunction(()=>$('lang').value==='' && current.id==='moon')
})

test('各宽度可切换作品，触摸滑动有效，过期后停止分发', async t => {
  const p = await setup(t)
  await p.goto(index)
  for (const width of [320,390,768,1024,1440]) {
    await p.setViewportSize({width,height:840})
    assert.deepEqual(await p.evaluate(() => items.filter(item => {
      show(item)
      return document.documentElement.scrollWidth > innerWidth || !$('picture').querySelector('svg, .site-cover img')
    }).map(p => p.id)), [])
  }
  const before = await p.locator('#heading').textContent()
  await p.evaluate(() => {
    const target = document.querySelector('#picture')
    const touch = x => new Touch({identifier:0, target, clientX:x, clientY:40})
    target.dispatchEvent(new TouchEvent('touchstart', {touches:[touch(173)]}))
    target.dispatchEvent(new TouchEvent('touchend', {changedTouches:[touch(34)]}))
  })
  assert.notEqual(await p.locator('#heading').textContent(), before)
  await p.evaluate(() => {
    Date.now = () => Date.parse('2100-01-01')
    window.dispatchEvent(new Event('pageshow'))
  })
  assert.equal(await p.locator('#cards button').count(),0)
  assert.equal(await p.innerText('#dateline'),'公开选刊 · 暂无在架作品')
  assert.equal(await p.locator('#visit').getAttribute('href'),null)
  assert.ok(await p.locator('#feature').isHidden())
})

test('GitHub 评论入口随作品切换，使用独立网址，不主动请求第三方', async t => {
  const p = await setup(t)
  for (const path of [index, new URL('library/index.html',root).href]) {
    await p.goto(path)
    const seen = new Set()
    for (let step=0;step<2;step++) {
      const site = await p.locator('#visit,#open').getAttribute('href')
      await p.locator('.gh-comments').click()
      const links = p.locator('.gh-thread a')
      const create = new URL(await links.nth(1).getAttribute('href'))
      const search = new URL(await links.first().getAttribute('href'))
      assert.equal(create.origin,'https://github.com')
      assert.equal(create.pathname,'/sherlock-miller/webshow/discussions/new')
      assert.equal(create.searchParams.get('title'),'Webshow · '+new URL(site).href)
      assert(search.searchParams.get('discussions_q').includes(new URL(site).href))
      seen.add(create.href)
      await p.locator('.gh-thread button').click()
      await p.locator(path===index?'#next':'#random').click()
    }
    assert.equal(seen.size,2)
  }
})

test('封面索引与 siteCover 渲染器遵循同源约束并支持降级回退', async t => {
  const dataRaw = await readFile(new URL('covers-data.js', root), 'utf8')
  assert.ok(dataRaw.startsWith('const coversPicks = '))
  assert.doesNotMatch(dataRaw, /[<>]/)
  const parsed = JSON.parse(dataRaw.slice('const coversPicks = '.length))
  assert.equal(parsed.v, 1)
  assert.equal(parsed.base, 'covers/')
  assert.equal(parsed.extBase, '')
  assert.equal(typeof parsed.items, 'object')

  const rendererRaw = await readFile(new URL('covers.js', root), 'utf8')
  assert.doesNotMatch(rendererRaw, /innerHTML|https?:\/\//i)

  const p = await setup(t)
  await p.setContent('<div id="slot"></div>')
  await p.addScriptTag({
    content: `const coversPicks = ${JSON.stringify({
      v: 1,
      base: 'covers/',
      extBase: '',
      items: {
        'https://og.example/': { kind: 'og', file: '0123456789abcdef.webp', bg: '#112233', captured: '2027-01-01' },
        'https://logo.example/': { kind: 'logo', file: 'abcdef0123456789.webp', bg: 'bad', captured: '2027-01-01' },
        'https://ext.example/': { kind: 'shot', file: 'fedcba9876543210.webp', bg: '#223344', captured: '2027-01-01', ext: 1 },
        'https://tuple-og.example/': ['og', '1122334455667788.webp', '#334455', '2027-01-01'],
        'https://tuple-ext.example/': ['shot', '8877665544332211.webp', '#445566', '2027-01-01', 1],
        'https://tuple-bad.example/': ['og', '../evil.webp', '#112233', '2027-01-01'],
        'https://badfile.example/': { kind: 'og', file: '../evil.webp', bg: '#112233' },
        'https://badkind.example/': { kind: 'iframe', file: '0123456789abcdef.webp', bg: '#112233' },
      },
    })}`,
  })
  await p.addScriptTag({ path: fileURLToPath(new URL('covers.js', root)) })

  const result = await p.evaluate(() => {
    const slot = document.getElementById('slot')
    const ogSite = { url: 'https://og.example/' }
    const logoSite = { url: 'https://logo.example/', host: 'logo.example' }
    const extSite = { url: 'https://ext.example/' }
    const printSite = { url: 'https://og.example/', artMode: 'print' }
    const liveOk = { url: 'https://other.example/', cover: { kind: 'shot', url: '/media/covers/0123456789abcdef.webp', bg: '#abcdef' } }
    const liveBad = { url: 'https://other.example/', cover: { kind: 'shot', url: 'https://evil.example/a.webp', bg: '#abcdef' } }
    const liveTraverse = { url: 'https://other.example/', cover: { kind: 'shot', url: '/media/covers/../a.webp', bg: '#abcdef' } }

    const extWithoutBase = siteCover.resolve(extSite)
    const tupleExtWithoutBase = siteCover.resolve({ url: 'https://tuple-ext.example/' })
    window.webshowCoverExtBase = 'https://evil.example/covers/'
    const extWithExternalBase = siteCover.resolve(extSite)
    window.webshowCoverExtBase = '/media/covers/'
    const extWithLocalBase = siteCover.resolve(extSite)
    const tupleExtWithLocalBase = siteCover.resolve({ url: 'https://tuple-ext.example/' })
    delete window.webshowCoverExtBase

    let fallbackCount = 0
    const fallback = (el) => {
      fallbackCount++
      const span = document.createElement('span')
      span.className = 'fallback-mark'
      span.textContent = 'fallback'
      el.replaceChildren(span)
    }

    const printRendered = siteCover.render(slot, printSite, fallback)
    const printFallbackVisible = Boolean(slot.querySelector('.fallback-mark'))

    const ogRendered = siteCover.render(slot, ogSite, fallback, { eager: true })
    const ogImg = slot.querySelector('img.site-cover-img')
    const ogLoading = ogImg ? ogImg.getAttribute('loading') : null
    const ogSrc = ogImg ? ogImg.getAttribute('src') : null
    const ogClass = slot.firstElementChild ? slot.firstElementChild.className : ''
    ogImg.dispatchEvent(new Event('error'))
    ogImg.dispatchEvent(new Event('error'))
    const afterErrorFallback = Boolean(slot.querySelector('.fallback-mark'))

    const logoFullRendered = siteCover.render(slot, logoSite, fallback)
    const logoHost = slot.querySelector('.site-logo-host bdi')?.textContent ?? ''
    const logoCompactRendered = siteCover.render(slot, logoSite, fallback, { compact: true })
    const logoCompactClass = slot.firstElementChild ? slot.firstElementChild.className : ''

    return {
      ogResolve: siteCover.resolve(ogSite),
      tupleOgResolve: siteCover.resolve({ url: 'https://tuple-og.example/' }),
      tupleExtWithoutBase,
      tupleExtWithLocalBase,
      tupleBad: siteCover.has({ url: 'https://tuple-bad.example/' }),
      badFile: siteCover.has({ url: 'https://badfile.example/' }),
      badKind: siteCover.has({ url: 'https://badkind.example/' }),
      liveOk: siteCover.resolve(liveOk),
      liveBad: siteCover.resolve(liveBad),
      liveTraverse: siteCover.resolve(liveTraverse),
      extWithoutBase,
      extWithExternalBase,
      extWithLocalBase,
      printRendered,
      printFallbackVisible,
      ogRendered,
      ogLoading,
      ogSrc,
      ogClass,
      afterErrorFallback,
      fallbackCount,
      logoFullRendered,
      logoHost,
      logoCompactRendered,
      logoCompactClass,
    }
  })

  assert.equal(result.ogResolve, 'covers/0123456789abcdef.webp')
  assert.equal(result.tupleOgResolve, 'covers/1122334455667788.webp')
  assert.equal(result.tupleExtWithoutBase, null)
  assert.equal(result.tupleExtWithLocalBase, '/media/covers/8877665544332211.webp')
  assert.equal(result.tupleBad, false)
  assert.equal(result.badFile, false)
  assert.equal(result.badKind, false)
  assert.equal(result.liveOk, '/media/covers/0123456789abcdef.webp')
  assert.equal(result.liveBad, null)
  assert.equal(result.liveTraverse, null)
  assert.equal(result.extWithoutBase, null)
  assert.equal(result.extWithExternalBase, null)
  assert.equal(result.extWithLocalBase, '/media/covers/fedcba9876543210.webp')
  assert.equal(result.printRendered, false)
  assert.equal(result.printFallbackVisible, true)
  assert.equal(result.ogRendered, true)
  assert.equal(result.ogLoading, 'eager')
  assert.equal(result.ogSrc, 'covers/0123456789abcdef.webp')
  assert.equal(result.ogClass, 'site-cover site-cover--og')
  assert.equal(result.afterErrorFallback, true)
  assert.equal(result.fallbackCount, 2)
  assert.equal(result.logoFullRendered, true)
  assert.equal(result.logoHost, 'logo.example')
  assert.equal(result.logoCompactRendered, true)
  assert.equal(result.logoCompactClass, 'site-logo-mini')
})

test('封面目录校验与 live/server /media/covers 二进制同源分发', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'webshow-covers-'))
  const dbDir = await mkdtemp(join(tmpdir(), 'webshow-live-db-'))
  let app = null
  t.after(async () => {
    if (app) await app.stop()
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
    await rm(dbDir, { recursive: true, force: true, maxRetries: 3 })
  })

  const sample = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x00, 0xff])
  const validName = '0123456789abcdef.webp'
  await writeFile(join(dir, validName), sample)
  assert.deepEqual(coverFiles(pathToFileURL(dir + '/')), ['covers/' + validName])

  const badDir = await mkdtemp(join(tmpdir(), 'webshow-covers-bad-'))
  t.after(() => rm(badDir, { recursive: true, force: true }))
  await writeFile(join(badDir, 'not-hex.webp'), sample)
  assert.throws(() => coverFiles(pathToFileURL(badDir + '/')), /非法文件名/)

  const nestedDir = await mkdtemp(join(tmpdir(), 'webshow-covers-nested-'))
  t.after(() => rm(nestedDir, { recursive: true, force: true }))
  await mkdir(join(nestedDir, 'sub'))
  assert.throws(() => coverFiles(pathToFileURL(nestedDir + '/')), /非法目录项/)

  const bigDir = await mkdtemp(join(tmpdir(), 'webshow-covers-big-'))
  t.after(() => rm(bigDir, { recursive: true, force: true }))
  await writeFile(join(bigDir, validName), Buffer.alloc(122881, 1))
  assert.throws(() => coverFiles(pathToFileURL(bigDir + '/')), /120 KiB/)

  const config = configFromEnv({ WEBSHOW_LIVE_PORT: '0', WEBSHOW_COVERS_DIR: dir }, true)
  assert.equal(config.coversDir, dir)
  openDB(dbDir, { init: true }).close()
  app = await start({ config, dir: dbDir, auto: false })

  const okRes = await fetch(app.origin + '/media/covers/' + validName, { headers: { connection: 'close' } })
  assert.equal(okRes.status, 200)
  assert.equal(okRes.headers.get('content-type'), 'image/webp')
  assert.equal(okRes.headers.get('cache-control'), 'public, max-age=604800, immutable')
  assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(okRes.headers.get('cross-origin-resource-policy'), 'same-origin')
  const etag = okRes.headers.get('etag')
  assert.ok(etag)
  const received = Buffer.from(await okRes.arrayBuffer())
  assert.ok(received.equals(sample))

  const notModified = await fetch(app.origin + '/media/covers/' + validName, {
    headers: { 'if-none-match': etag, connection: 'close' },
  })
  assert.equal(notModified.status, 304)
  await notModified.arrayBuffer()

  const missing = await fetch(app.origin + '/media/covers/fedcba9876543210.webp', { headers: { connection: 'close' } })
  assert.equal(missing.status, 404)
  await missing.text()

  const invalid = await fetch(app.origin + '/media/covers/bad.png', { headers: { connection: 'close' } })
  assert.equal(invalid.status, 404)
  await invalid.text()

  const staticCoverJs = await fetch(app.origin + '/showcase/covers.js', { headers: { connection: 'close' } })
  assert.equal(staticCoverJs.status, 200)
  assert.equal(staticCoverJs.headers.get('content-type'), 'text/javascript; charset=utf-8')
  await staticCoverJs.text()

  const shell = await fetch(app.origin + '/showcase/shell.js', { headers: { connection: 'close' } })
  assert.equal(shell.status, 200)
  assert.equal(shell.headers.get('content-type'), 'text/javascript; charset=utf-8')
  assert.equal(await shell.text(), await readFile(new URL('shell.js', root), 'utf8'))
})

test('选刊 · 期号归档系统（Vol.01 / Vol.02）卷首语与 #issue= 视图及旧链接兼容', async t => {
  const p = await setup(t)
  await p.goto(index)

  const meta = await p.evaluate(() => {
    const ids = editorialIssues.map(issue => issue.id)
    const idSet = new Set(ids)
    const invalid = picks.filter(item => !item.issue || !idSet.has(item.issue)).map(item => item.id)
    const vol02Count = picks.filter(item => item.issue === 'vol-02' && recent(item)).length
    return { ids, uniqueCount: idSet.size, invalid, vol02Count, totalCount: picks.filter(recent).length }
  })
  assert.equal(meta.ids.length, meta.uniqueCount)
  assert.ok(meta.ids.includes('vol-01') && meta.ids.includes('vol-02'))
  assert.deepEqual(meta.invalid, [])
  assert.equal(meta.vol02Count, 6)
  assert.ok(await p.locator('#issueLead').isHidden())

  await p.goto(index + '#issue=vol-02')
  await p.waitForFunction(() => $('issue').value === 'vol-02')
  assert.ok(await p.locator('#issueLead').isVisible())
  const leadText = await p.locator('#issueLead').innerText()
  assert.match(leadText, /Vol\.02/)
  assert.match(leadText, /课本上没法拖动的那张图/)
  assert.equal(await p.locator('#cards button').count(), 6)
  assert.equal(await p.locator('#number').innerText(), '01 / 06')

  await p.setViewportSize({ width: 320, height: 840 })
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

  await p.selectOption('#issue', '')
  assert.ok(await p.locator('#issueLead').isHidden())
  assert.equal(await p.locator('#cards button').count(), meta.totalCount)

  await p.goto(index + '#work-astar&issue=vol-02')
  await p.waitForFunction(() => $('issue').value === 'vol-02' && current?.id === 'astar')
  assert.ok(await p.locator('#issueLead').isVisible())

  await p.goto(index + '#work-moon')
  await p.waitForFunction(() => $('issue').value === '' && current?.id === 'moon')
  assert.ok(await p.locator('#issueLead').isHidden())

  await p.goto(index + '#issue=invalid-999')
  await p.waitForFunction(() => $('issue').value === '' && items.length === picks.filter(recent).length)
  assert.ok(await p.locator('#issueLead').isHidden())
})

test('选刊 · 真实封面（og / logo / shot）渲染、坏图回退 SVG 与全视口 1.8:1 画幅零溢出', async t => {
  const picksRaw = await readFile(new URL('picks.js', root), 'utf8')
  const pickUrls = [...picksRaw.matchAll(/url:\s*'([^']+)'/g)].map(m => m[1]).slice(0, 4)
  assert.equal(pickUrls.length, 4)

  const testCovers = {
    v: 1,
    base: 'covers/',
    extBase: '',
    items: {
      [pickUrls[0]]: ['og', '1111111111111111.webp', '#e8efe6', '2027-01-01', 0],
      [pickUrls[1]]: ['logo', '2222222222222222.webp', '#d9e3f0', '2027-01-01', 0],
      [pickUrls[2]]: ['shot', '3333333333333333.webp', '#eef1f6', '2027-01-01', 0],
      [pickUrls[3]]: ['og', '4444444444444444.webp', '#f5f2ea', '2027-01-01', 0],
    },
  }
  const tinyWebp = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64')
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
  }
  const server = createServer(async (req, res) => {
    const reqPath = new URL(req.url, 'http://127.0.0.1').pathname
    if (reqPath === '/covers-data.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' })
      res.end('const coversPicks = ' + JSON.stringify(testCovers))
      return
    }
    if (['/covers/1111111111111111.webp', '/covers/2222222222222222.webp', '/covers/3333333333333333.webp'].includes(reqPath)) {
      res.writeHead(200, { 'Content-Type': 'image/webp' })
      res.end(tinyWebp)
      return
    }
    if (reqPath === '/covers/4444444444444444.webp') {
      res.writeHead(200, { 'Content-Type': 'image/webp' })
      res.end(Buffer.from('not-a-valid-webp'))
      return
    }
    const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '')
    if (rel.includes('..')) {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      const body = await readFile(new URL(rel, root))
      const ext = rel.slice(rel.lastIndexOf('.'))
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const port = server.address().port
  const origin = `http://127.0.0.1:${port}`

  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  t.after(() => browser.close())
  const errors = []
  const externalRequests = []
  const p = await browser.newPage({ hasTouch: true })
  p.setDefaultTimeout(5000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await p.context().route(/^https?:/, route => {
    const reqUrl = route.request().url()
    if (reqUrl.startsWith(origin + '/')) return route.continue()
    externalRequests.push(reqUrl)
    return route.abort()
  })

  await p.setViewportSize({ width: 1280, height: 840 })
  await p.goto(`${origin}/index.html`)

  // 焦点卡默认选中第一条（og），eager 加载且完整渲染
  await p.locator('#picture .site-cover--og img.site-cover-img').waitFor({ state: 'visible' })
  assert.equal(await p.evaluate(() => {
    const img = document.querySelector('#picture .site-cover--og img.site-cover-img')
    return Boolean(img && img.getAttribute('loading') === 'eager' && img.getAttribute('src') === 'covers/1111111111111111.webp' && img.complete && img.naturalWidth > 0)
  }), true)

  // 网格缩略卡：第 1 条 og（lazy）、第 2 条 logo 纸质品牌卡、第 3 条 shot、第 4 条坏图回退 SVG
  const cards = p.locator('#cards button')
  await cards.nth(3).locator('svg').waitFor({ state: 'visible' })
  assert.equal(await cards.nth(0).locator('.site-cover--og img.site-cover-img').getAttribute('loading'), 'lazy')
  assert.equal(await cards.nth(1).locator('.site-cover--logo .site-logo-badge img.site-logo-img').count(), 1)
  assert.equal(await cards.nth(2).locator('.site-cover--shot img.site-cover-img').count(), 1)
  assert.equal(await cards.nth(3).locator('.site-cover').count(), 0)

  // 切换焦点卡至 logo 纸质品牌卡
  await cards.nth(1).click()
  await p.locator('#picture .site-cover--logo img.site-logo-img').waitFor({ state: 'visible' })
  const expectedHost = new URL(pickUrls[1]).hostname.replace(/^www\./, '')
  assert.equal(await p.locator('#picture .site-logo-host').innerText(), expectedHost)
  assert.equal(await p.evaluate(() => {
    const img = document.querySelector('#picture .site-cover--logo img.site-logo-img')
    return Boolean(img && img.complete && img.naturalWidth > 0)
  }), true)

  // 切换焦点卡至 shot 页面预览
  await cards.nth(2).click()
  await p.locator('#picture .site-cover--shot img.site-cover-img').waitFor({ state: 'visible' })
  assert.equal(await p.evaluate(() => {
    const img = document.querySelector('#picture .site-cover--shot img.site-cover-img')
    return Boolean(img && img.complete && img.naturalWidth > 0)
  }), true)

  // 切换焦点卡至坏图用例，应自动降级回 SVG
  await cards.nth(3).click()
  await p.locator('#picture svg').waitFor({ state: 'visible' })
  assert.equal(await p.locator('#picture .site-cover').count(), 0)

  // 320px 与 1280px 视口下严格保持 1.8:1 画幅且零横向溢出
  for (const width of [1280, 320]) {
    await p.setViewportSize({ width, height: 840 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px overflow`)
    const badTiles = await cards.evaluateAll(tiles => tiles.flatMap(tile => {
      const box = tile.firstElementChild.getBoundingClientRect()
      if (Math.abs(box.width / box.height - 1.8) > 0.02 || tile.scrollWidth > tile.clientWidth + 1) {
        return [`${tile.innerText} (${box.width}x${box.height})`]
      }
      return []
    }))
    assert.deepEqual(badTiles, [], `${width}px tile aspect/overflow`)
  }

  assert.deepEqual(errors, [])
  assert.deepEqual(externalRequests, [])
})

const shellOrigin = 'http://127.0.0.1:4310'
const shellKey = 'webshow.appearance'

async function shellFixture(t) {
  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  const context = await browser.newContext({ colorScheme: 'light' })
  const errors = []
  t.after(async () => {
    await browser.close()
    assert.deepEqual(errors, [])
  })
  context.on('page', page => page.on('pageerror', err => errors.push(err.message)))
  const script = await readFile(new URL('shell.js', root), 'utf8')
  const select = '<select data-appearance aria-label="外观"><option value="system">跟随系统</option>' +
    '<option value="light">白天</option><option value="dark">夜间</option></select>'
  const documents = []
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== shellOrigin) {
      errors.push(url.href)
      return route.abort()
    }
    if (url.pathname === '/shell.js') return route.fulfill({ contentType: 'text/javascript', body: script })
    if (url.pathname === '/probe.js') return route.fulfill({
      contentType: 'text/javascript',
      body: 'window.firstTheme = document.documentElement.dataset.theme'
    })
    const path = url.pathname
    documents.push(path)
    const entry = path.includes('/library/') ? 'library' : path.includes('/friends/') ? 'community' :
      path.startsWith('/webshow/') ? 'public' : 'live'
    return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; base-uri 'none'" },
      body: '<!doctype html><meta name="theme-color" content="#f5f2ea">' +
        '<script src="/shell.js" data-entry="' + entry + '"></script>' +
        '<script src="/probe.js"></script><body>' + select + '<input>' + select
    })
  })
  return { context, documents }
}

test('共享入口 · 仅部署根跳转一次，保留明确栏目、作品、分享和回调', async t => {
  const { context, documents } = await shellFixture(t)
  for (const [from, to] of [['/', '/showcase/library/index.html#flow=1'],
    ['/webshow/', '/webshow/library/index.html#flow=1']]) {
    const page = await context.newPage()
    await page.goto(shellOrigin + '/friends/')
    documents.length = 0
    await page.goto(shellOrigin + from, { waitUntil: 'commit' })
    await page.waitForURL(shellOrigin + to)
    assert.deepEqual(documents, [from, to.split('#')[0]])
    await page.goBack()
    assert.equal(page.url(), shellOrigin + '/friends/')
    await page.close()
  }
  const page = await context.newPage()
  for (const path of ['/webshow/index.html', '/webshow/#index', '/webshow/#join',
    '/webshow/#issue=vol-02', '/webshow/#work-moon', '/webshow/?next=https://outside.invalid/',
    '/webshow/library/', '/webshow/library/#circle=zju', '/friends/', '/showcase/index.html',
    '/?work=waves', '/github/callback?code=test', '/github/callback', '/nested/',
    '/#discover', '/#saved', '/#comments/123', '/#circle', '/#studio', '/#review', '/#manage']) {
    // A new document for every fragment, so the head script actually runs.
    await page.goto('about:blank')
    await page.goto(shellOrigin + path)
    assert.equal(page.url(), shellOrigin + path)
    assert.equal(await page.evaluate(() => window.firstTheme), 'light')
  }
})

async function checkAppearance(page, preference, theme) {
  await page.waitForFunction(expected => document.documentElement.dataset.theme === expected.theme &&
    document.querySelector('select').value === expected.preference, { preference, theme })
  assert.deepEqual(await page.evaluate(() => ({
    selected: [...document.querySelectorAll('select')].map(el => el.value),
    scheme: [...document.querySelectorAll('meta[name=color-scheme]')].map(el => el.content),
    color: [...document.querySelectorAll('meta[name=theme-color]')].map(el => el.content)
  })), {
    selected: [preference, preference], scheme: [theme],
    color: [theme === 'dark' ? '#191a17' : '#f5f2ea']
  })
}

test('共享外观 · 首绘、系统变化、双标签、清空和重复恢复时保持同步', async t => {
  const { context } = await shellFixture(t)
  await context.addInitScript(() => {
    window.writes = 0
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (...args) {
      if (args[0] === 'webshow.appearance') window.writes++
      return save.apply(this, args)
    }
  })
  const a = await context.newPage()
  const b = await context.newPage()
  await a.goto(shellOrigin + '/webshow/index.html')
  await checkAppearance(a, 'system', 'light')
  await a.emulateMedia({ colorScheme: 'dark' })
  await checkAppearance(a, 'system', 'dark')
  await a.fill('input', '未提交')
  await a.locator('select').last().selectOption('light')
  await a.emulateMedia({ colorScheme: 'light' })
  await a.emulateMedia({ colorScheme: 'dark' })
  await checkAppearance(a, 'light', 'light')
  await b.emulateMedia({ colorScheme: 'dark' })
  await b.goto(shellOrigin + '/friends/')
  assert.equal(await b.evaluate(() => window.firstTheme), 'light')
  await checkAppearance(b, 'light', 'light')
  await b.locator('select').first().selectOption('dark')
  await checkAppearance(a, 'dark', 'dark')
  await a.emulateMedia({ colorScheme: 'light' })
  await checkAppearance(a, 'dark', 'dark')
  await a.locator('select').first().selectOption('system')
  await checkAppearance(a, 'system', 'light')
  await checkAppearance(b, 'system', 'dark')
  assert.equal(await b.evaluate(key => localStorage.getItem(key), shellKey), 'system')
  await b.evaluate(key => localStorage.setItem(key, 'invalid'), shellKey)
  await b.reload()
  assert.equal(await b.evaluate(() => window.firstTheme), 'dark')
  await checkAppearance(b, 'system', 'dark')
  await b.locator('select').last().selectOption('dark')
  await checkAppearance(a, 'dark', 'dark')
  await b.evaluate(() => localStorage.clear())
  await checkAppearance(a, 'system', 'light')
  await a.evaluate(() => {
    localStorage.setItem('webshow.appearance', 'dark')
    for (let i = 0; i < 3; i++) window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  await checkAppearance(a, 'dark', 'dark')
  await a.locator('select').last().selectOption('light')
  await checkAppearance(b, 'light', 'light')
  assert.equal(await a.evaluate(() => window.writes), 4)
  assert.equal(await b.evaluate(() => window.writes), 1)
  assert.equal(await a.inputValue('input'), '未提交')
})

test('共享外观 · 读取被拒或写入失败时仍可切换，恢复页面保留本页选择', async t => {
  const { context } = await shellFixture(t)
  for (const blockReads of [true, false]) {
    const page = await context.newPage()
    await page.addInitScript(block => {
      const denied = () => { throw new DOMException('Storage disabled', 'SecurityError') }
      if (block) Object.defineProperty(window, 'localStorage', { get: denied })
      else Storage.prototype.setItem = denied
    }, blockReads)
    await page.goto(shellOrigin + '/webshow/library/')
    await checkAppearance(page, 'system', 'light')
    await page.locator('select').first().selectOption('dark')
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await checkAppearance(page, 'dark', 'dark')
    await page.locator('select').last().selectOption('system')
    await checkAppearance(page, 'system', 'light')
    await page.close()
  }
})

test('公开版首页 · 根地址与子路径直达连续逛，保留作品锚点、期号、清筛刷新、#join 与外观记忆', async t => {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.txt': 'text/plain; charset=utf-8',
  }
  const server = createServer(async (req, res) => {
    const reqPath = new URL(req.url, 'http://127.0.0.1').pathname
    const stripped = reqPath.startsWith('/webshow/') ? reqPath.slice('/webshow/'.length) : reqPath.replace(/^\/+/, '')
    const rel = !stripped || stripped.endsWith('/') ? stripped + 'index.html' : stripped
    if (rel.includes('..')) {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      const body = await readFile(new URL(rel, root))
      const ext = rel.slice(rel.lastIndexOf('.'))
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = `http://127.0.0.1:${server.address().port}`

  const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
  t.after(() => browser.close())
  const errors = []
  const external = []
  const p = await browser.newPage({ viewport: { width: 1280, height: 840 } })
  p.setDefaultTimeout(8000)
  p.on('pageerror', e => errors.push(e.message))
  await p.context().route(/^https?:/, route => {
    const reqUrl = route.request().url()
    if (reqUrl.startsWith(origin + '/')) return route.continue()
    external.push(reqUrl)
    return route.abort()
  })

  // 根地址与子路径直达连续逛，无选刊闪现
  for (const [entry, expected] of [
    ['/', '/library/index.html#flow=1'],
    ['/webshow/', '/webshow/library/index.html#flow=1'],
  ]) {
    await p.goto('about:blank')
    await p.goto(origin + entry, { waitUntil: 'commit' })
    await p.waitForURL(origin + expected)
    await p.locator('#flowBar').waitFor({ state: 'visible' })
    assert.equal(await p.locator('#feature').count(), 0)
  }

  // 裸根带作品锚点保留在选刊，点站标回连续逛首页
  await p.goto('about:blank')
  await p.goto(origin + '/webshow/#work-moon')
  await p.locator('#feature').waitFor({ state: 'visible' })
  assert.match(await p.locator('#heading').innerText(), /如果月球只有 1 像素/)
  await p.locator('.brand').click()
  await p.waitForURL(origin + '/webshow/library/index.html#flow=1')
  await p.locator('#flowBar').waitFor({ state: 'visible' })

  // 裸根带期号与清筛刷新停留在选刊 index.html
  await p.goto('about:blank')
  await p.goto(origin + '/webshow/#issue=vol-02')
  await p.locator('#issueLead').waitFor({ state: 'visible' })
  await p.locator('#issue').selectOption('')
  await p.locator('#filters button', { hasText: '收藏' }).click()
  await p.locator('#empty').waitFor({ state: 'visible' })
  assert.equal(new URL(p.url()).pathname, '/webshow/index.html')
  await p.reload()
  await p.locator('#feature').waitFor({ state: 'visible' })

  // #join 锚点保留
  await p.goto('about:blank')
  await p.goto(origin + '/webshow/#join')
  await p.locator('#join').waitFor({ state: 'visible' })
  assert.equal(new URL(p.url()).hash, '#join')

  // 选刊页外观选择记忆 + 导航回首页 + 五档宽度无溢出
  await p.goto(origin + '/webshow/index.html')
  const select = p.locator('select[data-appearance]')
  await select.selectOption('dark')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await p.evaluate(() => localStorage.getItem('webshow.appearance')), 'dark')
  for (const width of [320, 390, 768, 1280, 1707]) {
    await p.setViewportSize({ width, height: 840 })
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `选刊页 ${width}px 横向溢出`
    )
  }
  await p.setViewportSize({ width: 1280, height: 840 })
  await p.locator('header nav a', { hasText: '连续逛' }).click()
  await p.waitForURL(origin + '/webshow/library/index.html#flow=1')
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark')

  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
})
