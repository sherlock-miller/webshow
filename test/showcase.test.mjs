import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readdir, readFile } from 'node:fs/promises'

const root = new URL('../showcase/', import.meta.url)
const index = new URL('index.html', root).href
const base = 'https://sherlock-miller.github.io/webshow/'

test('公开选刊仅含静态资源，分享图和页面使用相同站点', async () => {
  assert.deepEqual((await readdir(root)).sort(),
    ['.nojekyll', 'app.js', 'comments.js', 'community.css', 'community.html', 'community.js', 'cover.png', 'index.html', 'languages.js', 'library', 'mark.svg', 'network-data.js', 'network.js', 'picks.js', 'prints.js', 'style.css'])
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
  await p.waitForSelector('#flowBar')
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
      return document.documentElement.scrollWidth > innerWidth || !$('picture').querySelector('svg')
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
