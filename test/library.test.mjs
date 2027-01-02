import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {test} from 'node:test'
import {readdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const root=new URL('../showcase/library/',import.meta.url)
const index=new URL('index.html',root).href
const site='https://sherlock-miller.github.io/webshow/library/'
const data=await readFile(new URL('sites.js',root),'utf8')
const prefix='const webshowSites = '
const entries=JSON.parse(data.slice(prefix.length))
const campusData=await readFile(new URL('campuses.js',root),'utf8')
const campuses=JSON.parse(campusData.replace(/^const webshowCampuses = /,''))
for (const c of campuses) {
  for (const s of c.sites)
    entries.push([s.url,s.title,s.topic,s.lang,'U',s.evidence || s.url,s.checked,[c.id,c.name],s.note])
}

test('网站库只包含静态公开资源，所有记录均有来源、日期、主题和唯一的原站地址',async()=>{
  assert.deepEqual((await readdir(root)).sort(),['campuses.js','circles.css','circles.js','covers-data.js','credits.txt','index.html','library.css','library.js','network-data.js','sites.js','stream.css','stream.js'])
  const coversRaw=await readFile(new URL('covers-data.js',root),'utf8')
  assert.ok(coversRaw.startsWith('const coversLibrary = '))
  assert.doesNotMatch(coversRaw,/[<>]/)
  const coversMeta=JSON.parse(coversRaw.slice('const coversLibrary = '.length))
  assert.equal(coversMeta.v,1)
  assert.equal(coversMeta.base,'../covers/')
  assert.equal(coversMeta.extBase,'')
  assert.equal(typeof coversMeta.items,'object')
  assert.doesNotMatch(campusData,/[<>]/)
  assert.ok(campuses.length>=30)
  assert.equal(new Set(campuses.map(c=>c.id)).size,campuses.length)
  assert.equal(new Set(campuses.map(c=>c.name)).size,campuses.length)
  for (const c of campuses) {
    assert.match(c.id,/^[a-z]{2,12}$/)
    assert.ok(c.name && c.aliases && c.city && c.sites.length)
    for (const r of c.resources || []) {
      const target=new URL(r.url)
      assert.equal(target.protocol,'https:')
      assert.equal(target.username+target.password+target.port+target.hash+target.search,'')
      assert.ok(r.title && Number.isFinite(Date.parse(r.checked)))
    }
  }
  assert.ok(data.startsWith(prefix))
  assert.doesNotMatch(data,/[<>]/)
  const page=await readFile(index.startsWith('file:') ? new URL(index) : index,'utf8')
  assert.doesNotMatch(page,/<iframe|<base\b|<script [^>]*src="https?:|<img [^>]*src="https?:|http:\/\//i)
  assert.ok(page.includes('name="referrer" content="no-referrer"'))
  const hosts=new Set(),titles=new Set()
  for(const row of entries) {
    assert.equal(row.length,9)
    const [url,title,topic,lang,src,ref,date,tags,note]=row
    const target=new URL(url)
    assert.equal(target.protocol,'https:')
    assert.equal(target.username+target.password+target.port+target.search+target.hash,'')
    assert.match(target.hostname,/^[a-z0-9.-]+\.[a-z]{2,24}$/)
    assert.doesNotMatch(target.hostname,/\.local$|\.localhost$|\.internal$|\.onion$|^xn--|\.xn--/)
    const host=target.hostname.replace(/^www\./,'')
    assert.ok(!hosts.has(host),host)
    hosts.add(host)
    assert.ok(!titles.has(title.toLowerCase()),title)
    titles.add(title.toLowerCase())
    assert.ok(title.length>=2 && topic)
    const languages=lang.split('、')
    assert.equal(new Set(languages).size,languages.length)
    assert.ok(['其他','未标注'].includes(lang) || languages.every(l=>
      ['中文','英文','日文','德文','韩文','法文','西班牙文','葡萄牙文','俄文'].includes(l)),lang)
    assert.ok(['W','R','C','H','A','L','K','T','D','U'].includes(src))
    if (src==='U') {
      const evidence=new URL(ref)
      assert.equal(evidence.protocol,'https:')
      assert.equal(evidence.username+evidence.password+evidence.port+evidence.search+evidence.hash,'')
      assert.ok(note)
    }
    if(src==='R') assert.equal(new URL(ref).protocol,'https:')
    if(src==='H'||src==='T') assert.match(ref,/^\d+$/)
    assert.match(date,/^20\d\d-\d\d-\d\d$/)
    assert.ok(Number.isFinite(Date.parse(date)))
    assert.ok(Array.isArray(tags) && tags.every(x=>typeof x==='string') && typeof note==='string')
  }
  assert.equal(hosts.size,entries.length)
})

async function setup(t) {
  const browser=await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL||undefined})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true})
  page.setDefaultTimeout(7000)
  const alerts=[]
  page.on('pageerror',e=>alerts.push(e.message))
  page.on('console',m=>{if(m.type()==='error') alerts.push(m.text())})
  await page.context().route(/^https?:/,r=>{alerts.push(r.request().url());return r.abort()})
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:undefined})
    Object.defineProperty(navigator,'clipboard',{value:undefined})
  })
  t.after(()=>assert.deepEqual(alerts,[]))
  await page.goto(index)
  return page
}

test('网络条件 · 直连和语言取交集，随机、收藏与连续逛共用范围，单站分享不带偏好',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:640})
  await p.selectOption('#net','cn')
  await p.selectOption('#lang','中文')
  assert.match(await p.innerText('#access'),/大陆直连/)
  const count=await p.evaluate(()=>items.length)
  assert.ok(count>0)
  assert.equal(count,await p.evaluate(()=>all.filter(s=>s.languages.includes('中文') && siteNetwork.status(s)==='cn').length))
  assert.equal(await p.locator('#grid .network-badge.cn').count(),Math.min(24,count))
  await p.click('#bookmark')
  await p.click('#favorites')
  assert.equal(await p.locator('#grid .entry').count(),1)
  await p.click('#favorites')
  await p.click('#random')
  assert.equal(await p.evaluate(()=>siteNetwork.status(featured)),'cn')
  await p.click('#enterFlow')
  await p.click('#nextSite')
  await p.click('#tune')
  assert.equal(await p.inputValue('#flowNet'),'cn')
  await p.selectOption('#flowNet','unknown')
  assert.ok(await p.isDisabled('#backSite'))
  await p.keyboard.press('Escape')
  assert.equal(await p.inputValue('#net'),'unknown')
  assert.equal(await p.evaluate(()=>items.every(s=>s.languages.includes('中文') && siteNetwork.status(s)==='unknown')),true)
  await p.reload()
  await p.waitForSelector('#flowBar')
  assert.match(await p.innerText('#scope'),/待确认/)
  await p.click('#share')
  assert.match(await p.inputValue('#link'),/\/library\/#site=[\w.-]+$/)
  await p.keyboard.press('Escape')
  await p.click('#exitFlow')
  await p.click('#clear')
  assert.equal(await p.inputValue('#net'),'')
  assert.equal(await p.evaluate(()=>items.length),entries.length)
  await p.selectOption('#net','cn')
  await p.goto(index+'#circle=zju')
  await p.waitForFunction(()=>circles.current?.id==='zju')
  assert.equal(await p.inputValue('#net'),'cn')
  assert.equal(await p.evaluate(()=>items.every(s=>s.campus.id==='zju' && siteNetwork.status(s)==='cn')),true)
  await p.goto(index+'#net=cn&q=definitely-unlisted.invalid&flow=1')
  await p.waitForSelector('#none')
  assert.equal(await p.getAttribute('#open','href'),null)
  assert.ok(await p.isDisabled('#enterFlow'))
  await p.goto(index+'#net=bogus')
  await p.waitForFunction(()=>items.length===all.length)
  assert.equal(await p.inputValue('#net'),'')
})

test('网络条件 · 核验依据只用于原网址，30 天后独立过期，不改变站点收录期',async t=>{
  const p=await setup(t)
  const sample=await p.evaluate(()=>{
    const [date,,[url]]=networkLibrary.find(([,code])=>code==='cn')
    const start=Date.parse(date+'T00:00:00+08:00')
    return [siteNetwork.status({url},start), siteNetwork.status({url:url+'other'},start),
      siteNetwork.status({url},start-1),siteNetwork.status({url},start+30*86400000)]
  })
  assert.deepEqual(sample,['cn','unknown','unknown','unknown'])
  await p.selectOption('#net','cn')
  await p.evaluate(()=>{
    const last=Math.max(...networkLibrary.map(([date])=>Date.parse(date+'T00:00:00+08:00')))
    Date.now=()=>last+30*86400000
    window.dispatchEvent(new Event('pageshow'))
  })
  assert.equal(await p.getAttribute('#open','href'),null)
  assert.equal(await p.evaluate(()=>items.length),0)
  await p.selectOption('#net','unknown')
  assert.equal(await p.evaluate(()=>items.length),entries.length)
})

test('大学圈 · 按校名、简称和站名找圈，圈内筛选、分享、连续浏览不跨校',async t=>{
  const p=await setup(t)
  await p.click('#circlesNav')
  const tiles=p.locator('#circleGrid a')
  await tiles.first().waitFor()
  assert.equal(await tiles.count(),campuses.length)
  assert.equal(await p.evaluate(()=>window.scrollY),0)
  for (const q of ['浙大','ＺＪＵ','杭州','muchilli','NoughtQ']) {
    await p.fill('#circleQuery',q)
    assert.equal(await tiles.count(),1)
    assert.match(await tiles.first().getAttribute('href'),/^#circle=zju(&site=|$)/)
  }
  assert.match(await tiles.first().getAttribute('href'),/site=note.noughtq.top/)
  await p.fill('#circleQuery','')
  await p.setViewportSize({width:320,height:844})
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  const cityButtons=p.locator('#cityFilters button')
  assert.ok(await cityButtons.count()>10)
  assert.equal(await cityButtons.first().getAttribute('aria-pressed'),'true')
  await p.click('#cityFilters button[data-city="北京"]')
  assert.equal(await p.getAttribute('#cityFilters button[data-city="北京"]','aria-pressed'),'true')
  assert.equal(await tiles.count(),campuses.filter(c=>c.city==='北京').length)
  await p.fill('#circleQuery','北师')
  assert.equal(await tiles.count(),1)
  assert.match(await tiles.first().getAttribute('href'),/^#circle=bnu/)
  await p.fill('#circleQuery','')
  await p.click('#cityFilters button[data-city=""]')
  assert.equal(await tiles.count(),campuses.length)
  await tiles.first().click()
  const zju=campuses.find(c=>c.id==='zju')
  const urls=zju.sites.map(s=>s.url)
  const lead='https://muchili-code.github.io/'
  await p.waitForSelector('#open[href="'+lead+'"]')
  assert.equal(await p.locator('#grid article').count(),urls.length)
  assert.equal(await p.locator('#campusResources a').first().getAttribute('href'),'https://muchili-code.github.io/link/index.html')
  assert.ok(await p.isHidden('#source'))
  await p.click('#pinCircle')
  await p.fill('#q','生物医学')
  await p.click('#shareCircle')
  assert.equal(await p.inputValue('#link'),site+'#circle=zju')
  await p.keyboard.press('Escape')
  await p.reload()
  assert.equal(await p.inputValue('#q'),'生物医学')
  assert.equal(await p.getAttribute('#pinCircle','aria-pressed'),'true')
  await p.click('#clear')
  await p.click('#bookmark')
  await p.click('#favorites')
  assert.equal(await p.locator('#grid article').count(),1)
  await p.click('#clear')
  await p.click('#enterFlow')
  const round=await p.evaluate(()=>Array.from({length:items.length},()=>{
    const u=el('open').href
    el('nextSite').click()
    return u
  }))
  assert.deepEqual(new Set(round),new Set(urls))
  await p.reload()
  assert.ok(await p.isVisible('#flowBar'))
  assert.match(await p.innerText('#scope'),/浙江大学/)
  await p.click('#exitFlow')
  await p.click('#circleBar a[href="#circles"]')
  await p.click('#mine')
  assert.equal(await tiles.count(),1)
  await p.click('#libraryNav')
  await p.fill('#q','ZJU Muchili')
  assert.equal(await p.getAttribute('#open','href'),lead)
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  await p.selectOption('#source','U')
  await p.fill('#q','')
  assert.equal(await p.evaluate(()=>items.length),campuses.flatMap(c=>c.sites).length)
})

test('大学圈 · 所有学校有独立直达入口，移动端、过期与错误链接不泄漏其他结果',async t=>{
  const p=await setup(t)
  for (const c of campuses) {
    await p.goto(index+'#circle='+c.id)
    await p.waitForFunction(name=>document.title.startsWith(name+' · '),c.name)
    assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),c.sites.map(s=>s.url))
    for (const width of [320,390,768,1024]) {
      await p.setViewportSize({width,height:844})
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,c.name+' '+width)
    }
  }
  await p.goto(index+'#circle=invalid&site=optical.toys&flow=1')
  await p.waitForSelector('#circlesHub')
  assert.ok(await p.isHidden('#spot'))
  assert.equal(await p.getAttribute('#open','href'),null)
  await p.goto(index+'#circle=zju&site=optical.toys')
  await p.waitForSelector('#circleBar')
  assert.equal(await p.getAttribute('#open','href'),'https://muchili-code.github.io/')
  await p.evaluate(()=>{Date.now=()=>Date.parse('2100-01-01');window.dispatchEvent(new Event('pageshow'))})
  assert.equal(await p.getAttribute('#open','href'),null)
  assert.equal(await p.locator('#grid article').count(),0)
  assert.equal(await p.locator('#campusResources a').count(),0)
  await p.click('#circlesNav')
  await p.waitForSelector('#circlesHub')
  assert.equal(await p.locator('.circle-tile').count(),0)
})

test('个人圈 · 创建、编辑、收藏、分享快照，只能选择库内站点，不能冒充内置大学圈',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:700})
  await p.click('#circlesNav')
  await p.click('#createCircle')
  assert.ok(await p.isDisabled('#saveCircle'))
  await p.fill('#circleName','浙江大学')
  for (const q of ['Muchili','optical.toys']) {
    await p.fill('#siteQuery',q)
    await p.locator('#siteChoices button').first().click()
  }
  await p.click('#saveCircle')
  await p.waitForSelector('#circleBar')
  assert.equal(await p.innerText('#circleType'),'个人圈子')
  assert.equal(await p.locator('#grid article').count(),2)
  assert.ok(await p.isHidden('#suggestSite'))
  await p.click('#shareCircle')
  const link=new URL(await p.inputValue('#link'))
  await p.keyboard.press('Escape')
  const query=new URLSearchParams(link.hash.slice(1))
  assert.equal(query.get('list'),'浙江大学')
  assert.equal(query.get('hosts'),'muchili-code.github.io,optical.toys')
  assert.ok(!query.has('circle'))
  await p.reload()
  await p.click('#editCircle')
  await p.fill('#circleName','同学的网站')
  await p.locator('#circleSelection button').last().click()
  await p.click('#saveCircle')
  await p.waitForFunction(()=>document.title.startsWith('同学的网站'))
  assert.equal(await p.locator('#grid article').count(),1)
  await p.click('#circlesNav')
  await p.click('#mine')
  assert.equal(await p.locator('.circle-tile').count(),1)
  await p.locator('.circle-tile').click()
  await p.click('#pinCircle')
  await p.goto(index+link.hash)
  await p.waitForFunction(()=>document.title.startsWith('浙江大学'))
  assert.equal(await p.locator('#grid article').count(),2)
  assert.equal(await p.getAttribute('#pinCircle','aria-pressed'),'false')
  await p.goto(index+'#list=%3Cimg%3E&hosts=bad.invalid,optical.toys,optical.toys')
  await p.waitForFunction(()=>document.title.startsWith('<img>'))
  assert.equal(await p.locator('#grid article').count(),1)
  assert.equal(await p.locator('#libraryTitle img').count(),0)
  assert.equal(await p.getAttribute('#open','href'),'https://optical.toys/')
})

test('大学圈 · 禁用本地存储后可浏览、临时收藏并通过链接重开个人圈子',async t=>{
  const p=await setup(t)
  await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled')}}))
  await p.goto(index+'#circle=zju')
  await p.reload()
  await p.click('#pinCircle')
  assert.match(await p.innerText('#toast'),/无法写入/)
  await p.click('#circlesNav')
  await p.click('#mine')
  assert.equal(await p.locator('.circle-tile').count(),1)
  await p.click('#createCircle')
  await p.fill('#circleName','临时圈子')
  await p.fill('#siteQuery','muchili')
  await p.locator('#siteChoices button').first().click()
  await p.click('#saveCircle')
  await p.waitForSelector('#circleBar')
  await p.reload()
  assert.equal(await p.innerText('#circleType'),'个人圈子')
  assert.equal(await p.getAttribute('#open','href'),'https://muchili-code.github.io/')
  assert.equal(await p.getAttribute('#pinCircle','aria-pressed'),'false')
})

async function swipe(p, dy, dx=0) {
  const {x,y,width,height}=await p.locator('#art').boundingBox()
  const client=await p.context().newCDPSession(p)
  const point=t=>({x:x+width/2+dx*t, y:y+height/2+dy*t})
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0)]})
  for (const t of [.25,.5,.75,1]) await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(t)]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await client.detach()
}

test('连续逛 · 触屏手势、键盘、分享、评论、回退与刷新保留当前网址及筛选',async t=>{
  const p=await setup(t)
  const current=()=>p.getAttribute('#open','href')
  await p.setViewportSize({width:390,height:844})
  await p.selectOption('#lang','英文')
  await p.locator('#topics').getByText('互动游戏',{exact:true}).click()
  await p.click('#enterFlow')
  assert.ok(await p.isHidden('#browse'))
  const first=await current()
  await swipe(p,5,85)
  assert.equal(await current(),first)
  await swipe(p,-90)
  await p.waitForFunction(a=>document.querySelector('#open').href!==a,first)
  const second=await current()
  await swipe(p,90)
  await p.waitForFunction(a=>document.querySelector('#open').href===a,first)
  await p.keyboard.press('ArrowDown')
  assert.equal(await current(),second)
  await p.click('#share')
  assert.equal(await p.inputValue('#link'),site+'#site='+new URL(second).hostname.replace(/^www\./,''))
  await p.keyboard.press('Escape')
  await p.click('.gh-comments')
  assert.equal(await p.locator('.gh-thread small').innerText(),second)
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Escape')
  assert.equal(await current(),second)
  assert.ok(await p.isVisible('#flowBar'))
  await p.click('#bookmark')
  await p.click('#like')
  await p.reload()
  assert.equal(await current(),second)
  assert.equal(await p.getAttribute('#like','aria-pressed'),'true')
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  await p.click('#nextSite')
  assert.match(await p.locator('#meta').innerText(),/^互动游戏 · .*英文/)
  assert.ok(await p.evaluate(()=>featured.languages.includes('英文')))
  const last=await current()
  await p.keyboard.press('Escape')
  assert.equal(await current(),last)
  assert.equal(await p.inputValue('#lang'),'英文')
  assert.ok(await p.isVisible('#browse'))
  await p.click('#enterFlow')
  await p.goBack()
  await p.locator('#browse').waitFor()
  assert.equal(await current(),last)
})

test('连续逛 · 在筛选范围内一轮不重复，支持屏蔽、撤销、清空和单条收藏',async t=>{
  const p=await setup(t)
  await p.selectOption('#source','W')
  await p.locator('#topics').getByText('互动游戏',{exact:true}).click()
  await p.click('#enterFlow')
  const current=()=>p.getAttribute('#open','href')
  const first=await current()
  await p.click('#like')
  await p.click('#bookmark')
  await p.click('#less')
  const second=await current()
  assert.notEqual(second,first)
  await p.click('#undoLess')
  assert.equal(await current(),first)
  assert.equal(await p.getAttribute('#like','aria-pressed'),'true')
  await p.click('#less')
  assert.equal(await current(),second)
  const rounds=await p.evaluate(()=>{
    const count=items.length-1, urls=[]
    for(let i=0;i<count*3;i++) {urls.push(el('open').href);el('nextSite').click()}
    return {count,urls}
  })
  assert(!rounds.urls.includes(first))
  assert.equal(new Set(rounds.urls.slice(0,rounds.count)).size,rounds.count)
  assert.ok(rounds.urls.every((site,i)=>!i||site!==rounds.urls[i-1]))
  await p.reload()
  await p.click('#tune')
  await p.uncheck('#personalize')
  assert.match(await p.locator('#stats').innerText(),/1 个不感兴趣/)
  await p.click('#resetPrefs')
  await p.click('#exitFlow')
  await p.click('#favorites')
  await p.click('#enterFlow')
  assert.equal(await current(),first)
  assert.ok(await p.isDisabled('#less'))
  assert.ok(await p.isDisabled('#nextSite'))
  await p.click('#bookmark')
  assert.ok(await p.isVisible('#none'))
  assert.ok(await p.isHidden('#flowBar'))
  assert.equal(await current(),null)
})

test('连续逛 · 相同随机序列下喜欢、收藏和打开的主题优先，关闭偏好后恢复探索',async t=>{
  const p=await setup(t)
  const picks=await p.evaluate(()=>{
    const key='webshow-stream-v1'
    const target=items.find(s=>s.topic==='地图旅行' && s.note)
    const start=items.find(s=>s.topic==='生活随笔')
    const choose=(kind,personal=true)=>{
      localStorage.setItem(key,JSON.stringify({personal,liked:kind==='like'?[target.host]:[]}))
      sessionStorage.setItem(key,JSON.stringify({opened:kind==='open'?[target.host]:[]}))
      saved=new Set(kind==='save'?[target.host]:[])
      // Keep the shuffled buckets and topic draw identical in each trial.
      Math.random=()=>0.5
      const deck=createStream()
      deck.enter(start)
      el('nextSite').click()
      const topic=featured.topic
      deck.leave()
      return topic
    }
    return [choose('none'),choose('like'),choose('save'),choose('open'),choose('like',false)]
  })
  assert.deepEqual(picks,['互动游戏','地图旅行','地图旅行','地图旅行','互动游戏'])
})

test('网站库 · 语言按可用版本分类，数量随范围更新，双语站不重复，旧链接可用',async t=>{
  const p=await setup(t)
  const names=await p.evaluate(()=>siteLanguage.names)
  for (const name of [...names,'多语言']) {
    const rows=entries.filter(r=>name==='多语言'?r[3].includes('、'):r[3].split('、').includes(name))
    if (!rows.length) continue
    const option=p.locator('#lang option[value="'+name+'"]')
    assert.equal(await option.textContent(),name+' · '+rows.length.toLocaleString('en-US'))
    await p.selectOption('#lang',name)
    assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),rows.map(s=>s[0]))
  }
  await p.fill('#q','flexboxfroggy.com')
  for (const name of ['英文','中文','多语言']) {
    await p.selectOption('#lang',name)
    assert.equal(await p.locator('#grid .entry').count(),1)
    assert.equal(await p.getAttribute('#open','href'),'https://flexboxfroggy.com/')
    assert.equal(await p.locator('#lang option[value="中文"]').textContent(),'中文 · 1')
  }
  await p.click('#clear')
  await p.goto(index+'#lang=其他')
  await p.waitForFunction(()=>el('lang').value==='其他')
  assert.ok(await p.evaluate(()=>items.every(s=>!['中文','英文','未标注'].includes(s.lang))))
  assert.ok(await p.evaluate(()=>items.some(s=>s.host==='seaside-station.com')))
  await p.goto(index+'#circle=zju&lang=zh-Hant')
  await p.waitForFunction(()=>el('lang').value==='中文')
  const expected=campuses.find(c=>c.id==='zju').sites.filter(s=>s.lang.includes('中文'))
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),expected.map(s=>s.url))
  await p.goto(index+'#circle=zju&lang=de')
  await p.waitForFunction(()=>el('lang').value==='德文')
  assert.equal(await p.getAttribute('#open','href'),null)
  assert.ok(await p.isDisabled('#enterFlow'))
  await p.click('#clear')
  assert.ok(await p.evaluate(()=>items.length && items.every(s=>s.campus.id==='zju')))
})

test('连续逛 · 只看覆盖语言偏好，切换后不跨范围，分享和清除不带出个人偏好',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:568})
  await p.click('#enterFlow')
  await p.click('#tune')
  const current=await p.evaluate(()=>featured.languages[0])
  await p.selectOption('#recommendLang',current)
  assert.ok((await p.textContent('#reason')).includes('优先推荐 · '+current))
  await p.selectOption('#recommendLang','off')
  assert.doesNotMatch(await p.textContent('#reason'),/优先推荐|浏览器语言|阅读偏好/)
  await p.selectOption('#recommendLang','中文')
  await p.selectOption('#flowLang','日文')
  assert.ok(await p.isDisabled('#recommendLang'))
  assert.match(await p.innerText('#languageHint'),/只看日文/)
  assert.ok(await p.evaluate(()=>el('settings').scrollWidth<=el('settings').clientWidth))
  await p.keyboard.press('Escape')
  assert.equal(new URLSearchParams(new URL(p.url()).hash.slice(1)).get('lang'),'日文')
  assert.ok(await p.isDisabled('#backSite'))
  const round=await p.evaluate(()=>Array.from({length:items.length},()=>{
    const host=featured.host
    if (!featured.languages.includes('日文')) throw Error(host)
    el('nextSite').click()
    return host
  }))
  assert.equal(new Set(round).size,round.length)
  assert.ok(round.length>1)
  await p.reload()
  await p.click('#tune')
  assert.equal(await p.inputValue('#flowLang'),'日文')
  assert.equal(await p.inputValue('#recommendLang'),'中文')
  await p.selectOption('#flowLang','')
  await p.uncheck('#personalize')
  assert.ok(await p.isDisabled('#recommendLang'))
  await p.check('#personalize')
  assert.ok(await p.isEnabled('#recommendLang'))
  await p.selectOption('#recommendLang','英文')
  await p.keyboard.press('Escape')
  await p.click('#share')
  assert.match(await p.inputValue('#link'),/\/library\/#site=[\w.-]+$/)
  await p.keyboard.press('Escape')
  await p.reload()
  await p.click('#tune')
  assert.equal(await p.inputValue('#recommendLang'),'英文')
  await p.click('#resetPrefs')
  await p.click('#tune')
  assert.equal(await p.inputValue('#recommendLang'),'auto')
})

test('连续逛 · 固定随机序列比较浏览器语言、反馈、明确偏好和关闭偏好',async t=>{
  const p=await setup(t)
  await p.addInitScript(()=>Object.defineProperty(navigator,'language',{value:'zh-TW'}))
  await p.reload()
  const result=await p.evaluate(()=>{
    const key='webshow-stream-v1'
    const sample=lang=>all.filter(s=>s.topic==='编程技术' && s.lang===lang && s.languages.length===1 && !s.note).slice(0,140)
    const zh=sample('中文'), en=sample('英文')
    const mostlyEnglish=[zh[0],...en]
    const preferEnglish=siteLanguage.profile([],'英文')
    Math.random=()=>0.99
    const exploreAll=siteLanguage.draw(mostlyEnglish,preferEnglish)===mostlyEnglish
    Math.random=()=>0
    const boostOnly=siteLanguage.draw(mostlyEnglish,preferEnglish).every(s=>s.lang==='英文')
    const fallback=siteLanguage.draw(zh,preferEnglish)===zh
    items=[...zh,...en]
    const count=(language,personal=true,feedback=false)=>{
      const hosts=feedback ? en.slice(0,6).map(s=>s.host) : []
      localStorage.setItem(key,JSON.stringify({personal,language,liked:hosts.slice(0,2)}))
      sessionStorage.setItem(key,JSON.stringify({opened:hosts.slice(2,4)}))
      saved=new Set(hosts.slice(4))
      let seed=63
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
      const deck=createStream()
      deck.enter()
      const hostsSeen=new Set()
      let chinese=0
      for(let i=0;i<120;i++){
        if(featured.lang==='中文') chinese++
        hostsSeen.add(featured.host)
        el('nextSite').click()
      }
      if(hostsSeen.size!==120) throw Error('重复推荐')
      deck.leave()
      return chinese
    }
    return {
      exploreAll,boostOnly,fallback,
      auto:count('auto'),learned:count('auto',true,true),manual:count('中文',true,true),
      english:count('英文'),neutral:count('off'),disabled:count('中文',false,true)
    }
  })
  assert.ok(result.exploreAll && result.boostOnly && result.fallback)
  assert.equal(result.neutral,result.disabled)
  assert.ok(result.auto>result.neutral && result.learned<result.neutral, JSON.stringify(result))
  assert.ok(result.manual>result.auto && result.manual<120, JSON.stringify(result))
  assert.ok(result.english>0 && result.english<result.neutral,JSON.stringify(result))
})

test('连续逛 · 直接进入、禁用存储、宽窄屏切换和到期撤下',async t=>{
  const p=await setup(t)
  await p.addInitScript(()=>{
    for (const key of ['localStorage','sessionStorage']) Object.defineProperty(window,key,{get(){throw new Error(key)}})
  })
  await p.goto(index+'#flow=1&site=optical.toys')
  await p.reload()
  assert.ok(await p.isVisible('#flowBar'))
  await p.click('#like')
  await p.click('#nextSite')
  await p.click('#backSite')
  assert.equal(await p.getAttribute('#like','aria-pressed'),'true')
  for (const [width,height] of [[320,568],[390,844],[844,390],[768,1024],[1280,800]]) {
    await p.setViewportSize({width,height})
    const overflow=await p.evaluate(()=>{
      const long=[...items].sort((a,b)=>b.title.length-a.title.length).slice(0,10)
      return long.some(s=>{
        show(s)
        return el('spot').scrollWidth>el('spot').clientWidth+1 ||
          document.documentElement.scrollWidth>innerWidth || el('flowNav').getBoundingClientRect().bottom>innerHeight+1
      })
    })
    assert.equal(overflow,false,'width '+width)
  }
  await p.evaluate(()=>{Date.now=()=>Date.parse('2100-01-01'); window.dispatchEvent(new Event('pageshow'))})
  assert.ok(await p.isHidden('#flowBar'))
  assert.ok(await p.isVisible('#none'))
  assert.equal(await p.getAttribute('#open','href'),null)
})

test('网站库支持多词、主题、来源、语言组合和无重复随机，分享只含站点标识',async t=>{
  const p=await setup(t)
  const url=()=>p.getAttribute('#open','href')
  const n=await p.evaluate(()=>all.length)
  assert.equal(n,entries.length,'到期数据应复检或撤下')
  assert.equal(await p.locator('#grid article').count(),24)
  await p.selectOption('#source','W')
  await p.selectOption('#lang','英文')
  await p.locator('#topics').getByText('互动游戏',{exact:true}).click()
  await p.fill('#q','ＯＰＴＩＣＡＬ  toys')
  assert.equal(await url(),'https://optical.toys/')
  assert.equal(await p.locator('#grid article').count(),1)
  assert.ok(await p.isDisabled('#random'))
  await p.click('#bookmark')
  await p.reload()
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  await p.click('#share')
  assert.equal(await p.inputValue('#link'),site+'#site=optical.toys')
  await p.keyboard.press('Escape')
  await p.click('#clear')
  await p.click('#favorites')
  assert.equal(await p.locator('#grid article').count(),1)
  await p.click('.star')
  assert.ok(await p.isVisible('#none'))
  assert.equal(await url(),null)
  await p.click('#clear')
  await p.selectOption('#source','W')
  await p.locator('#topics').getByText('互动游戏',{exact:true}).click()
  const count=await p.evaluate(()=>items.length)
  assert.ok(count>5)
  const visited=new Set([await url()])
  for(let i=1;i<count;i++) {await p.click('#random');visited.add(await url())}
  assert.equal(visited.size,count)
  const last=await url()
  await p.click('#random')
  assert.notEqual(last,await url())
  await p.goto(index+'#site=optical.toys')
  await p.waitForFunction(()=>document.querySelector('#open').href==='https://optical.toys/')
  assert.equal(await p.inputValue('#q'),'')
  assert.equal(await p.inputValue('#source'),'')
  await p.goto(index+'#site=not-in-collection.invalid')
  await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('不可用'))
})

test('网站库分页和直达链接完整，小屏不溢出，收藏和过期处理遵守原站边界',async t=>{
  const p=await setup(t)
  const href=()=>p.getAttribute('#open','href')
  await p.click('#nextPage')
  assert.equal(await p.inputValue('#page'),'2')
  await p.reload()
  assert.equal(await p.inputValue('#page'),'2')
  await p.fill('#page','999999')
  await p.press('#page','Enter')
  assert.equal(await p.inputValue('#page'),String(Math.ceil(entries.length/24)))
  assert.ok(await p.isDisabled('#nextPage'))
  await p.click('#prevPage')
  const dest=await p.locator('#grid a').first().getAttribute('href')
  await p.locator('.star').first().click()
  await p.locator('.detail').first().click()
  assert.equal(await href(),dest)
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  await p.reload()
  assert.equal(await href(),dest)
  for(const width of [320,390,540,760,768,1024,1440]) {
    await p.setViewportSize({width,height:860})
    const over=await p.evaluate(()=>{
      const examples=[...all].sort((a,b)=>b.title.length-a.title.length).slice(0,24)
      el('grid').replaceChildren(...examples.map(card))
      return examples.some(s=>{show(s);return document.documentElement.scrollWidth>innerWidth})
    })
    assert.equal(over,false,'width '+width)
  }
  const views=await p.evaluate(()=>{
    const result=[]
    for(let i=1;i<=Math.ceil(items.length/size);i++) {
      showPage(i,false)
      for(const a of el('grid').querySelectorAll('a')){
        if(a.rel!=='noopener noreferrer external'||a.target!=='_blank')throw Error(a.href)
        result.push(a.getAttribute('href'))
      }
    }
    return result
  })
  assert.deepEqual(views,entries.map(x=>x[0]))
  await p.evaluate(()=>{
    Date.now=()=>Date.parse('2100-01-01')
    window.dispatchEvent(new Event('pageshow'))
  })
  assert.equal(await href(),null)
  assert.equal(await p.locator('#grid a').count(),0)
  assert.ok(await p.isHidden('#spot'))
  assert.ok(await p.isVisible('#none'))
})

test('收藏导出 · 生成安全转义的 Netscape 浏览器书签 HTML',async t=>{
  const p=await setup(t)
  await p.evaluate(()=>{
    const create=URL.createObjectURL.bind(URL)
    URL.createObjectURL=blob=>{ window.__bookmarkBlob=blob; return create(blob) }
  })
  const entry=await p.evaluate(()=>{
    const site=all[0]
    site.title='收藏 & <img src=x onerror="alert(1)"> \'引号\''
    return {host:site.host,url:site.url}
  })
  await p.fill('#q',entry.host)
  await p.click('#bookmark')
  await p.click('#favorites')
  assert.ok(await p.isVisible('#exportBookmarks'))
  await p.click('#exportBookmarks')
  const html=await p.evaluate(()=>window.__bookmarkBlob.text())
  assert.ok(html.includes('<!DOCTYPE NETSCAPE-Bookmark-file-1>'))
  assert.ok(html.includes(`HREF="${entry.url.replaceAll('&','&amp;')}"`))
  assert.ok(html.includes('收藏 &amp; &lt;img src=x onerror=&quot;alert(1)&quot;&gt; &#39;引号&#39;'))
  assert.doesNotMatch(html,/<img\b|onerror="/i)
})

test('手机连续逛刷新后保留回看顺序，并同步返回后的收藏',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:390,height:844})
  await p.goto(index+'#flow=1')
  const current=()=>p.getAttribute('#open','href')
  const first=await current()
  await p.tap('#nextSite')
  const second=await current()
  await p.tap('#nextSite')
  const third=await current()
  assert.equal(new Set([first,second,third]).size,3)
  await p.reload()
  assert.equal(await current(),third)
  await p.evaluate(()=>{
    localStorage.setItem(storageKey,JSON.stringify([featured.host]))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  assert.equal(await current(),third)
  await p.tap('#backSite')
  assert.equal(await current(),second)
  await p.keyboard.press('ArrowUp')
  assert.equal(await current(),first)
  await p.setViewportSize({width:320,height:844})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    ['spot','signals','flowNav'].every(id=>el(id).scrollWidth<=el(id).clientWidth)))
})

test('连续逛只恢复最近 24 张，清除浏览记录后刷新也不能回看，收藏保留',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:390,height:844})
  await p.goto(index+'#flow=1')
  const hosts=await p.evaluate(()=>{
    const visited=[featured.host]
    for(let i=0;i<28;i++) {
      el('nextSite').click()
      visited.push(featured.host)
    }
    return visited
  })
  const history=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('webshow-stream-v1')).trail)
  await p.reload()
  assert.deepEqual(await history(),{current:hosts.at(-1),before:hosts.slice(-25,-1),scope:''})
  assert.ok(await p.isEnabled('#backSite'))
  await p.tap('#bookmark')
  await p.tap('#tune')
  await p.tap('#resetPrefs')
  const cleared=async()=>{
    assert.ok(await p.isDisabled('#backSite'))
    assert.deepEqual(await history(),{current:hosts.at(-1),before:[],scope:''})
    assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  }
  await cleared()
  await p.reload()
  await cleared()
})

test('首屏种子覆盖各主题，主题内探索提示优先',()=>{
  const rows=entries.filter(r=>r[4]!=='U')
  const seeds=rows.slice(0,600)
  const topics=new Set(rows.map(r=>r[2]))
  for (const topic of topics) {
    const group=rows.filter(r=>r[2]===topic)
    const first=seeds.filter(r=>r[2]===topic)
    assert.ok(first.length>=Math.min(group.length,6),topic)
    assert.equal(first.filter(r=>r[8]).length,Math.min(first.length,group.filter(r=>r[8]).length),topic)
  }
})

// Hold idle work until each assertion explicitly releases a batch. A hash change
// alone would reuse the document, so load a fresh page for every cold start.
async function deferredPage(t) {
  const p=await setup(t)
  await p.addInitScript(()=>{
    window.idleQueue=[]
    window.requestIdleCallback=fn=>idleQueue.push(fn)
  })
  return async hash=>{
    await p.goto('about:blank')
    await p.goto(index+hash)
    return p
  }
}

test('首屏只构建 600 站和全部校园站，空闲批次不替换卡片、焦点或回看栈',async t=>{
  const start=await deferredPage(t)
  const seeds=600+campuses.flatMap(c=>c.sites).length
  const p=await start('')
  assert.equal(await p.evaluate(()=>byHost.size),seeds)
  assert.equal(await p.locator('#grid article').count(),24)
  assert.match(await p.innerText('#size'),new RegExp(entries.length.toLocaleString('en-US')))
  const counts=await p.evaluate(()=>Array.from(el('lang').options,o=>[o.value,o.text]))
  for (const [name,text] of counts.slice(1)) {
    const n=entries.filter(r=>name==='多语言'?r[3].includes('、'):r[3].split('、').includes(name)).length
    assert.equal(text,name+' · '+n.toLocaleString('en-US'))
  }
  await p.focus('#q')
  const first=await p.evaluateHandle(()=>el('grid').firstChild)
  for (let n=seeds;n<entries.length;n+=2500) {
    const size=await p.evaluate(()=>{idleQueue.shift()();return items.length})
    assert.equal(size,Math.min(n+2500,entries.length))
  }
  assert.ok(await p.evaluate(card=>document.activeElement===el('q') && el('grid').firstChild===card,first))
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),entries.map(r=>r[0]))
  await start('#flow=1')
  assert.equal(await p.evaluate(()=>items.length),seeds)
  const previous=await p.getAttribute('#open','href')
  await p.click('#nextSite')
  const current=await p.getAttribute('#open','href')
  await p.evaluate(()=>{while(idleQueue.length) idleQueue.shift()()})
  assert.equal(await p.evaluate(()=>items.length),entries.length)
  assert.equal(await p.getAttribute('#open','href'),current)
  assert.ok(await p.evaluate(()=>document.activeElement===el('nextSite')))
  await p.click('#backSite')
  assert.equal(await p.getAttribute('#open','href'),previous)
  await p.click('#nextSite')
  assert.equal(await p.getAttribute('#open','href'),current)
  const round=await p.evaluate(()=>Array.from({length:80},()=>{el('nextSite').click();return featured.url}))
  assert.equal(new Set([previous,current,...round]).size,82)
})

test('空闲前直达尾部站点、搜索和圈子，交互筛选及全量统计立即补齐',async t=>{
  const start=await deferredPage(t)
  const row=entries.filter(r=>r[4]!=='U').at(-1)
  const host=new URL(row[0]).hostname.replace(/^www\./,'')
  const p=await start('#site='+host)
  assert.equal(await p.getAttribute('#open','href'),row[0])
  assert.ok(await p.evaluate(()=>byHost.size<webshowSites.length && el('none').hidden))
  await p.click('#bookmark')
  await start('#q='+encodeURIComponent(host))
  assert.equal(await p.getAttribute('#open','href'),row[0])
  assert.equal(await p.getAttribute('#bookmark','aria-pressed'),'true')
  await start('#list=test&hosts='+host)
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),[row[0]])
  await start('#circle='+campuses[0].id)
  await p.evaluate(()=>{while(idleQueue.length) idleQueue.shift()()})
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),campuses[0].sites.map(s=>s.url))
  await start('')
  await p.fill('#q',host)
  assert.equal(await p.evaluate(()=>byHost.size),entries.length)
  assert.equal(await p.getAttribute('#open','href'),row[0])
  await start('')
  await p.selectOption('#lang','法文')
  const french=entries.filter(r=>r[3].split('、').includes('法文')).map(r=>r[0])
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),french)
  await p.evaluate(()=>{while(idleQueue.length) idleQueue.shift()()})
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),french)
  await start('')
  assert.equal(await p.evaluate(()=>all.length),entries.length)
  assert.equal(await p.evaluate(()=>items.length),entries.length)
})

test('没有 requestIdleCallback 时通过定时器完成全库加载',async t=>{
  const p=await setup(t)
  await p.addInitScript(()=>{window.requestIdleCallback=undefined})
  await p.reload()
  await p.waitForFunction(n=>items.length===n,entries.length)
  assert.deepEqual(await p.evaluate(()=>items.map(s=>s.url)),entries.map(r=>r[0]))
})

test('连续逛冷启动恢复种子以外的历史，不截断偏好，补齐后保留前进顺序',async t=>{
  const start=await deferredPage(t)
  const p=await start('')
  const sites=entries.filter(r=>r[4]!=='U').map(r=>new URL(r[0]).hostname.replace(/^www\./,''))
  const liked=sites.slice(-700), current=liked[0], previous=liked[1]
  await p.evaluate(({liked,current,previous})=>{
    const key='webshow-stream-v1'
    localStorage.setItem(key,JSON.stringify({liked}))
    sessionStorage.setItem(key,JSON.stringify({viewed:[previous,current],trail:{before:[previous],current,scope:''}}))
  },{liked,current,previous})
  await start('#flow=1')
  assert.equal(await p.evaluate(()=>featured.host),current)
  assert.equal(await p.getAttribute('#like','aria-pressed'),'true')
  await p.click('#backSite')
  assert.equal(await p.evaluate(()=>featured.host),previous)
  await p.evaluate(()=>{while(idleQueue.length) idleQueue.shift()()})
  await p.click('#nextSite')
  assert.equal(await p.evaluate(()=>featured.host),current)
  assert.equal(await p.evaluate(()=>items.length),entries.length)
})

test('直接连续逛按需渲染列表，空闲前后退出都保留当前站点、焦点和全库计数',async t=>{
  const start=await deferredPage(t)
  for (const complete of [false,true]) {
    const p=await start('#flow=1')
    await p.waitForFunction(()=>document.activeElement===el('title'))
    assert.equal(await p.locator('#grid article').count(),0)
    await p.click('#nextSite')
    const current=await p.getAttribute('#open','href')
    if (complete) await p.evaluate(()=>{while(idleQueue.length) idleQueue.shift()()})
    await p.click('#exitFlow')
    assert.equal(await p.getAttribute('#open','href'),current)
    assert.ok(await p.evaluate(()=>document.activeElement===el('enterFlow')))
    assert.equal(await p.locator('#grid article').count(),24)
    assert.match(await p.innerText('#count'),new RegExp(entries.length.toLocaleString('en-US')))
    await p.selectOption('#lang','日文')
    assert.equal(await p.evaluate(()=>items.length),entries.filter(r=>r[3].split('、').includes('日文')).length)
  }
})

test('连续逛范围切换隔离回看记录，筛选范围不补入范围外站点',async t=>{
  const p=await setup(t)
  const topics=await p.evaluate(()=>[...new Set(all.map(s=>s.topic))]
    .filter(topic=>all.filter(s=>s.topic===topic).length>1).slice(0,2))
  assert.equal(topics.length,2)
  await p.goto(index+'#topic='+encodeURIComponent(topics[0])+'&flow=1')
  const firstScope=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('webshow-stream-v1')).trail)
  assert.ok(firstScope.scope.includes('topic='))
  await p.click('#nextSite')
  const oldHost=await p.evaluate(()=>featured.host)
  await p.goto(index+'#topic='+encodeURIComponent(topics[1])+'&flow=1')
  const secondScope=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('webshow-stream-v1')).trail)
  assert.notEqual(secondScope.scope,firstScope.scope)
  assert.deepEqual(secondScope.before,[])
  assert.notEqual(secondScope.current,oldHost)
})

test('从第 2 页进入连续逛只增加一次历史并退出恢复页码、范围和浏览器前进后退',async t=>{
  const p=await setup(t)
  await p.goto(index+'#topic='+encodeURIComponent('互动游戏'))
  assert.ok(Number(await p.textContent('#total'))>1)
  await p.click('#nextPage')
  const page=await p.inputValue('#page')
  const beforeLength=await p.evaluate(()=>history.length)
  const scope=await p.evaluate(()=>location.hash)
  await p.evaluate(()=>scrollTo(0,280))
  await p.click('#enterFlow')
  assert.equal(await p.evaluate(()=>history.length),beforeLength+1)
  assert.equal(await p.evaluate(()=>history.state.webshowFlowEntry),true)
  await p.click('#nextSite')
  await p.click('#exitFlow')
  await p.waitForFunction(()=>!document.body.classList.contains('flow'))
  assert.equal(await p.inputValue('#page'),page)
  assert.equal(await p.evaluate(()=>new URLSearchParams(location.hash.slice(1)).get('flow')),null)
  assert.ok((await p.evaluate(()=>location.hash)).includes('page='+page))
  await p.click('#enterFlow')
  await p.evaluate(()=>history.back())
  await p.waitForFunction(()=>!document.body.classList.contains('flow'))
  assert.equal(await p.inputValue('#page'),page)
  await p.evaluate(()=>history.forward())
  await p.waitForFunction(()=>document.body.classList.contains('flow'))
  assert.equal(await p.evaluate(()=>new URLSearchParams(location.hash.slice(1)).get('flow')),'1')
  assert.ok(scope.includes('topic='))
  assert.equal(page,'2')
  assert.equal(await p.evaluate(()=>new URLSearchParams(location.hash.slice(1)).get('topic')),'互动游戏')
})

test('连续逛 · 刷新后按钮和 Esc 恢复原列表的位置与焦点',async t=>{
  const p=await setup(t)
  for (const key of ['button','Escape']) {
    await p.goto(index+'#page=2')
    await p.waitForFunction(()=>document.querySelector('#page').value==='2')
    const top=await p.evaluate(()=>{
      document.querySelector('#enterFlow').focus()
      scrollTo(0,120)
      return scrollY
    })
    assert.equal(top,120)
    await p.keyboard.press('Enter')
    await p.click('#nextSite')
    await p.reload()
    await p.waitForSelector('#flowBar')
    if (key==='button') await p.click('#exitFlow')
    else await p.keyboard.press(key)
    await p.waitForFunction(y=>scrollY===y && document.activeElement.id==='enterFlow',top)
    assert.equal(await p.inputValue('#page'),'2')
    assert.ok(await p.isVisible('#browse'))
    assert.equal(await p.evaluate(()=>history.state?.webshowFlowEntry),undefined)
  }
})

test('连续逛冷启动 3 站微引导与快捷键速查面板正常展示、持久化且无溢出',async t=>{
  const p = await setup(t)
  await p.setViewportSize({width:390,height:844})
  await p.click('#enterFlow')
  await p.locator('#flowGuide').waitFor({state:'visible'})
  assert.match(await p.innerText('#flowGuide'),/换.*站/)
  await p.click('#nextSite')
  await p.locator('#flowGuide').waitFor({state:'visible'})
  await p.click('#nextSite')
  assert.match(await p.innerText('#flowGuide'),/已逛 3 站/)
  await p.click('#nextSite')
  assert.equal(await p.isVisible('#flowGuide'),false)
  await p.goto(index)
  await p.click('#enterFlow')
  assert.equal(await p.isVisible('#flowGuide'),false)

  await p.click('#flowHelp')
  assert.equal(await p.isVisible('#flowShortcuts'),true)
  assert.equal(await p.getAttribute('#flowHelp','aria-expanded'),'true')
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await p.keyboard.press('Escape')
  assert.equal(await p.isVisible('#flowShortcuts'),false)
  assert.equal(await p.isVisible('#flowBar'),true)
  await p.keyboard.press('?')
  assert.equal(await p.isVisible('#flowShortcuts'),true)
  await p.keyboard.press('?')
  assert.equal(await p.isVisible('#flowShortcuts'),false)
  await p.click('#exitFlow')

  await p.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{value:{getItem(){throw new Error('blocked')},setItem(){throw new Error('blocked')}}})
  })
  await p.goto(index)
  await p.click('#enterFlow')
  await p.locator('#flowGuide').waitFor({state:'visible'})
  await p.click('.flow-guide-close')
  assert.equal(await p.isVisible('#flowGuide'),false)
})

test('网站库、列表徽章与连续逛接入真实封面、品牌卡、坏图降级与零外联',async t=>{
  const now=Date.now()
  const freshEntries=entries.filter(row=>Date.parse(row[6]+'T00:00:00+08:00')+90*86400000>now).slice(0,5)
  assert.equal(freshEntries.length,5)
  const [siteOg,siteLogo,siteShot,siteBroken,siteExt]=freshEntries.map(row=>({
    url:row[0],
    host:new URL(row[0]).hostname.replace(/^www\./,'')
  }))
  const testCovers={
    v:1,
    base:'../covers/',
    extBase:'',
    items:{
      [siteOg.url]:['og','1111111111111111.webp','#e8efe6','2027-01-01',0],
      [siteLogo.url]:['logo','2222222222222222.webp','#f5f2ea','2027-01-01',0],
      [siteShot.url]:['shot','3333333333333333.webp','#eef1f6','2027-01-01',0],
      [siteBroken.url]:['og','4444444444444444.webp','#f5f2ea','2027-01-01',0],
      [siteExt.url]:['og','5555555555555555.webp','#f5f2ea','2027-01-01',1]
    }
  }
  const tinyWebp=Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=','base64')
  const showcaseRoot=new URL('../showcase/',import.meta.url)
  const mimeTypes={
    '.html':'text/html; charset=utf-8',
    '.js':'application/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8',
    '.svg':'image/svg+xml',
    '.txt':'text/plain; charset=utf-8',
    '.webp':'image/webp'
  }
  const unexpectedExtRequests=[]
  const server=createServer(async(req,res)=>{
    const reqPath=new URL(req.url,'http://127.0.0.1').pathname
    if (reqPath==='/library/covers-data.js') {
      res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8'})
      res.end('const coversLibrary = '+JSON.stringify(testCovers))
      return
    }
    if (['/covers/1111111111111111.webp','/covers/2222222222222222.webp','/covers/3333333333333333.webp'].includes(reqPath)) {
      res.writeHead(200,{'Content-Type':'image/webp'})
      res.end(tinyWebp)
      return
    }
    if (reqPath==='/covers/4444444444444444.webp') {
      res.writeHead(200,{'Content-Type':'image/webp'})
      res.end(Buffer.from('not-a-valid-webp'))
      return
    }
    if (reqPath.includes('5555555555555555')) {
      unexpectedExtRequests.push(reqPath)
      res.writeHead(404)
      res.end()
      return
    }
    const rel=reqPath.replace(/^\/+/,'')
    if (rel.includes('..')) {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      const fileUrl=new URL(rel,showcaseRoot)
      const body=await readFile(fileUrl)
      const ext=rel.slice(rel.lastIndexOf('.'))
      res.writeHead(200,{'Content-Type':mimeTypes[ext] || 'application/octet-stream'})
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const {port}=server.address()
  const baseUrl=`http://127.0.0.1:${port}/library/index.html`

  const browser=await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL||undefined})
  t.after(()=>browser.close())
  const p=await browser.newPage({hasTouch:true})
  p.setDefaultTimeout(7000)
  const alerts=[]
  p.on('pageerror',e=>alerts.push(e.message))
  p.on('console',m=>{if(m.type()==='error') alerts.push(m.text())})
  await p.context().route(/^https?:/,r=>{
    const u=new URL(r.request().url())
    if (u.hostname==='127.0.0.1' && Number(u.port)===port) return r.continue()
    alerts.push(r.request().url())
    return r.abort()
  })
  t.after(()=>assert.deepEqual(alerts,[]))

  await p.setViewportSize({width:1280,height:800})
  await p.goto(`${baseUrl}#site=${siteOg.host}`)
  await p.locator('#art .site-cover--og img.site-cover-img').waitFor({state:'visible'})
  assert.equal(await p.evaluate(()=>{
    const img=document.querySelector('#art .site-cover--og img.site-cover-img')
    return Boolean(img && img.complete && img.naturalWidth>0)
  }),true)

  await p.goto(`${baseUrl}#site=${siteLogo.host}`)
  await p.locator('#art .site-cover--logo img.site-logo-img').waitFor({state:'visible'})
  assert.match(await p.innerText('#art .site-logo-host'),new RegExp(siteLogo.host.replace(/\./g,'\\.')))
  assert.equal(await p.evaluate(()=>{
    const img=document.querySelector('#art .site-cover--logo img.site-logo-img')
    const mini=document.querySelector('#grid .category .site-logo-mini')
    return Boolean(img && img.complete && img.naturalWidth>0 && mini && mini.complete && mini.naturalWidth>0)
  }),true)

  await p.goto(`${baseUrl}#site=${siteShot.host}`)
  await p.locator('#art .site-cover--shot img.site-cover-img').waitFor({state:'visible'})
  assert.equal(await p.evaluate(()=>{
    const img=document.querySelector('#art .site-cover--shot img.site-cover-img')
    return Boolean(img && img.complete && img.naturalWidth>0)
  }),true)

  await p.goto(`${baseUrl}#site=${siteBroken.host}`)
  await p.locator('#art svg').waitFor({state:'visible'})
  assert.equal(await p.locator('#art .site-cover').count(),0)

  await p.goto(`${baseUrl}#site=${siteExt.host}`)
  await p.locator('#art svg').waitFor({state:'visible'})
  assert.equal(await p.locator('#art .site-cover').count(),0)
  assert.deepEqual(unexpectedExtRequests,[])

  for (const vp of [{width:320,height:640},{width:390,height:844}]) {
    await p.setViewportSize(vp)
    await p.goto(`${baseUrl}#site=${siteShot.host}`)
    await p.locator('#art .site-cover--shot img.site-cover-img').waitFor({state:'visible'})
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const box=await p.locator('#art').boundingBox()
    assert.ok(box && box.height>box.width/2.2)

    await p.goto(`${baseUrl}#flow=1&site=${siteOg.host}`)
    await p.locator('body.flow #art .site-cover--og img.site-cover-img').waitFor({state:'visible'})
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    assert.equal(await p.isVisible('#open'),true)
    await p.click('#nextSite')
    await p.locator('#spot').waitFor({state:'visible'})
  }
})
