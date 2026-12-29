import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readdir, readFile } from 'node:fs/promises'

const root = new URL('../showcase/', import.meta.url)
const index = new URL('index.html', root).href
const base = 'https://sherlock-miller.github.io/webshow/'

test('公开选刊仅含静态资源，分享图和页面使用相同站点', async () => {
  assert.deepEqual((await readdir(root)).sort(),
    ['.nojekyll', 'app.js', 'comments.js', 'community.css', 'community.html', 'community.js', 'controls.js', 'cover.png', 'index.html', 'library', 'mark.svg', 'picks.js', 'prints.js', 'style.css'])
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
  await p.evaluate(()=>{ Math.random=()=>0 })
  for (let round=0;round<2;round++) {
    const seen = new Set([await url()])
    for (let i=1; i<entries.length; i++) { await p.locator('#shuffle').click(); seen.add(await url()) }
    assert.equal(seen.size, entries.length)
    const last=await url()
    await p.locator('#shuffle').click()
    assert.notEqual(await url(),last)
  }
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

test('选刊 · 从标题、作者和玩法搜索，回看后保留筛选，分享只含作品标识',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:390,height:844})
  await p.goto(index)
  const search=p.getByRole('searchbox',{name:'搜索选刊'})
  await p.keyboard.press('/')
  assert.equal(await search.count(),1)
  assert.ok(await search.evaluate(el=>el===document.activeElement))
  await search.fill('ＣＳＳ 阮一峰')
  const cards=p.locator('#cards button')
  assert.equal(await cards.count(),1)
  assert.match(await cards.first().innerText(),/九宫格/)
  await search.fill('不存在的标题')
  assert.ok(await p.isVisible('#empty'))
  await search.press('Escape')
  assert.ok(await cards.count()>1)
  await p.locator('#filters').getByText('阅读',{exact:true}).click()
  await search.fill('零 zeros')
  assert.equal(await cards.count(),1)
  await search.press('Enter')
  assert.equal(await p.innerText('#heading'),'造一块全是零的数据')
  await p.click('#save')
  await p.reload()
  assert.equal(await search.inputValue(),'零 zeros')
  assert.equal(await cards.count(),1)
  assert.equal(await p.getAttribute('#save','aria-pressed'),'true')
  await p.click('#share')
  assert.equal(await p.inputValue('#link'),base+'#work-tensor')
  await p.keyboard.press('Escape')
  await p.getByRole('button',{name:'返回选刊'}).click()
  assert.ok(await search.evaluate(el=>el===document.activeElement))
  await search.press('Escape')
  assert.ok(await cards.count()>1)
  assert.ok((await cards.allTextContents()).every(text=>text.includes('阅读')))
  await cards.last().click()
  await p.getByRole('button',{name:'返回选刊'}).click()
  assert.ok(await cards.last().evaluate(el=>el===document.activeElement))
})

test('选刊 · 玩法列表显示操作与设备，刷新或返回后保留选择，空结果可以一键重置', async t => {
  const p = await setup(t)
  await p.goto(index)
  const toggle = p.getByRole('button', { name:'玩法列表' })
  const saveFilter = p.locator('#filters [data-group="收藏"]')
  for (const width of [320,390,768,1440]) {
    await p.setViewportSize({width,height:840})
    const heading = await p.locator('#collection').boundingBox()
    const button = await toggle.boundingBox()
    const save = await saveFilter.boundingBox()
    assert.ok(heading.x + heading.width <= button.x)
    assert.ok(button.y + button.height <= save.y || button.x + button.width <= save.x)
    await toggle.click()
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
    await toggle.click()
  }
  await p.click('nav [href="#index"]')
  await toggle.click()
  await p.getByRole('button',{name:'图解',exact:true}).click()
  await p.fill('#pickSearch','傅里叶')
  const wave = p.locator('#cards button')
  assert.match(await wave.innerText(),/滑块/)
  assert.match(await wave.innerText(),/建议横屏/)
  await wave.click()
  await p.reload()
  await p.getByRole('button',{name:'返回选刊'}).click()
  assert.equal(await toggle.getAttribute('aria-pressed'),'true')
  assert.equal(await p.inputValue('#pickSearch'),'傅里叶')
  assert.ok(await wave.evaluate(el=>el===document.activeElement))
  await p.fill('#pickSearch','不存在的关键词')
  await p.getByRole('button',{name:'查看全部作品'}).click()
  assert.equal(await p.inputValue('#pickSearch'),'')
  assert.equal(await p.locator('#filters [aria-pressed=true]').innerText(),'全部')
  assert.ok(await p.locator('#pickSearch').evaluate(el=>el===document.activeElement))
  await toggle.click()
  assert.doesNotMatch(await wave.first().innerText(),/建议电脑/)
})

test('选刊 · 浏览器后退回到原来的卡片或搜索框，前进仍是选中的作品',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:390,height:844})
  await p.goto(index)
  await p.locator('#filters').getByText('阅读',{exact:true}).click()
  const cards=p.locator('#cards button')
  const count=await cards.count()
  assert.ok(count>2)
  const card=cards.nth(count-2)
  await card.evaluate(el=>el.scrollIntoView({block:'center'}))
  const top=(await card.boundingBox()).y
  await card.click()
  const selected=await p.getAttribute('#visit','href')
  await p.goBack()
  await card.and(p.locator(':focus')).waitFor()
  assert.equal(await cards.count(),count)
  assert.ok(Math.abs((await card.boundingBox()).y-top)<4)
  await p.goForward()
  await p.getByRole('button',{name:'返回选刊'}).waitFor()
  assert.equal(await p.getAttribute('#visit','href'),selected)
  await p.click('#backToIndex')
  await p.keyboard.press('/')
  const search=p.getByRole('searchbox',{name:'搜索选刊'})
  await search.fill('零 zeros')
  assert.equal(await cards.count(),1)
  await search.press('Enter')
  await p.reload()
  await p.goBack()
  await search.and(p.locator(':focus')).waitFor()
  assert.equal(await search.inputValue(),'零 zeros')
  assert.equal(await cards.count(),1)
  await search.press('Escape')
  assert.equal(await cards.count(),count)
})

test('选刊与网站库 · 手机首屏可直接开始，主要操作都有文字名称和足够的触摸面积',async t=>{
  const p=await setup(t)
  for (const path of [index,new URL('library/index.html',root).href]) {
    await p.goto(path)
    for (const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024]]) {
      await p.setViewportSize({width,height})
      const actions=p.locator('.options')
      for (const label of ['打开原站','收藏','分享','评论']) {
        const control=actions.getByRole(label==='打开原站'?'link':'button',{name:new RegExp(label)})
        const box=await control.boundingBox()
        assert.ok(box.width>=44 && box.height>=44,label+' @ '+width)
        assert.ok(box.x>=0 && box.x+box.width<=width,label+' @ '+width)
      }
      const first=p.locator(path===index?'#visit':'#open')
      const box=await first.boundingBox()
      assert.ok(box.y>=0 && box.y+box.height<=height,first+' @ '+width+' bottom '+(box.y+box.height))
      if (path!==index) assert.ok((await p.locator('#q').boundingBox()).y<200)
      assert.equal(await p.locator('nav [aria-current=page]').count(),1)
    }
  }
})

test('查看页内说明再刷新，选刊搜索和网站库筛选仍然有效',async t=>{
  const p=await setup(t)
  await p.goto(index)
  await p.fill('#pickSearch','阮一峰')
  const work=await p.getAttribute('#visit','href')
  await p.click('nav .more-link')
  assert.ok(await p.locator('#join').evaluate(section=>section.getBoundingClientRect().top<innerHeight))
  await p.reload()
  assert.equal(await p.inputValue('#pickSearch'),'阮一峰')
  assert.equal(await p.getAttribute('#visit','href'),work)
  await p.click('nav .browse-link')
  await p.selectOption('#lang','中文')
  await p.click('#guided')
  const site=await p.getAttribute('#open','href')
  await p.click('nav .more-link')
  await p.click('footer a[href="#browse"]')
  await p.reload()
  assert.equal(await p.inputValue('#lang'),'中文')
  assert.equal(await p.getAttribute('#guided','aria-pressed'),'true')
  assert.equal(await p.getAttribute('#open','href'),site)
  await p.goBack()
  assert.equal(await p.inputValue('#lang'),'中文')
  assert.ok(await p.locator('#about').evaluate(section=>section.getBoundingClientRect().top<innerHeight))
})

test('本地浏览选刊可往返朋友页和网站库，联网操作由读者选择',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:568})
  await p.goto(index)
  await p.getByRole('link',{name:'朋友',exact:true}).click()
  assert.match(await p.innerText('#status'),/本地预览/)
  const web=p.getByRole('link',{name:/在线打开/})
  assert.equal(await web.getAttribute('href'),base+'community.html')
  assert.equal(await p.locator('iframe').count(),0)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320)
  await p.getByRole('link',{name:'网站库',exact:true}).click()
  await p.getByRole('searchbox').waitFor()
  await p.getByRole('link',{name:'选刊',exact:true}).click()
  await p.getByRole('searchbox',{name:'搜索选刊'}).waitFor()
})

test('各宽度可切换作品，触摸滑动有效，过期后停止分发', async t => {
  const p = await setup(t)
  await p.goto(index)
  for (const width of [320,390,768,1024,1440]) {
    await p.setViewportSize({width,height:840})
    assert.deepEqual(await p.evaluate(() => {
      const top = () => $('next').getBoundingClientRect().top + scrollY
      const initial = top()
      return items.filter(item => {
        show(item)
        return document.documentElement.scrollWidth > innerWidth || !$('picture').querySelector('svg') ||
          Math.abs(top()-initial) > 1
      }).map(p => p.id)
    }), [], '切换长短标题时不溢出，翻页按钮不移动 @ ' + width)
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
