import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'

const base = 'https://sherlock-miller.github.io/webshow/'
const repo = 'sherlock-miller/webshow'
const client = `
  const config = document.currentScript.dataset
  const frame = document.createElement('iframe')
  frame.className = 'giscus-frame'
  frame.src = 'https://giscus.app/widget?' + new URLSearchParams(config)
  document.querySelector('.giscus').append(frame)
`
const widget = `<script>
  function login(user) {
    window.parent.postMessage({giscus:{discussion:{
      url:"https://github.com/sherlock-miller/webshow/discussions/7",
      repository:{nameWithOwner:"sherlock-miller/webshow"}
    },viewer:{login:user}}},"https://sherlock-miller.github.io")
  }
  login('giscus[bot]')
</script><button onclick="login('XiaoLin')">模拟授权</button>`

async function setup(t) {
  const b = await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL || undefined})
  const p = await b.newPage({viewport:{width:360,height:800}})
  p.setDefaultTimeout(12000)
  const errors = [], reads = [], files = []
  t.after(async()=>{await b.close();assert.deepEqual(errors,[])})
  p.on('pageerror', e=>errors.push(e.message))
  let mutual = false
  const a = {id:123,login:'Li'}, z = {id:345,login:'Xu'}
  await p.route('**/*', async r=>{
    const request = r.request()
    const u = new URL(request.url())
    if (request.method() !== 'GET') {
      errors.push('unexpected write')
      return r.abort()
    }
    if (u.href.startsWith(base)) {
      let file = u.pathname.slice('/webshow/'.length)
      if (!file || file.endsWith('/')) file += 'index.html'
      if (!/^(library\/)?[\w.-]+$/.test(file)) return r.abort()
      files.push(file)
      const body = await readFile(new URL('../showcase/'+file,import.meta.url))
      const contentType = {js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html; charset=utf-8'}[file.split('.').pop()]
      return r.fulfill({body,contentType})
    }
    const headers={'Access-Control-Allow-Origin':'*'}
    if (u.hostname==='giscus.app') {
      if (u.pathname==='/client.js') return r.fulfill({headers,contentType:'text/javascript',body:client})
      return r.fulfill({contentType:'text/html; charset=utf-8',body:widget})
    }
    if (u.hostname==='api.github.com') {
      reads.push(u.pathname)
      const results = {
        '/users/XiaoLin/followers':[a,z], '/users/XiaoLin/following':mutual?[a,z]:[a],
        '/users/Xu':{...z,type:'User'}, '/repos/Xu/xu.github.io':{name:'Xu.github.io',has_pages:true,owner:z},
        '/users/Li':{...a,type:'User',blog:'https://test.example/our-work'}
      }
      return r.fulfill({headers,json:results[u.pathname] || {}})
    }
    return r.abort()
  })
  return {p,reads,files,back:()=>{mutual=true}}
}

test('公网圈子 · 只接受对应 giscus 窗口的授权身份，互关显示、回关刷新与个人网站',async t=>{
  const {p,reads,back}=await setup(t)
  await p.goto(base+'community.html')
  assert.ok(await p.locator('#find input').evaluate(el=>parseFloat(getComputedStyle(el).borderTopWidth)>0),
    '朋友页独立加载时应显示搜索框边框')
  const iframe = p.frameLocator('.giscus-frame')
  await iframe.locator('button').waitFor()
  assert.equal(await p.locator('#network').isVisible(),false)
  assert.equal(await p.locator('#identity .login').innerText(),'使用 GitHub 登录')
  await p.evaluate(()=>window.postMessage({giscus:{viewer:{login:'Fake'},discussion:{
    url:'https://github.com/sherlock-miller/webshow/discussions/7',repository:{nameWithOwner:'sherlock-miller/webshow'}
  }}},location.origin))
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
  assert.equal(reads.length,0)
  await iframe.locator('button').press('Enter')
  await p.getByText('朋友 1',{exact:true}).waitFor()
  assert.equal(await p.locator('#cards-social .name').innerText(),'@Li')
  await p.getByText('看网站',{exact:true}).click()
  await p.getByText(/个人网站/).waitFor()
  assert.equal(await p.locator('#cards-social a').nth(1).getAttribute('href'),'https://test.example/our-work')
  await p.getByText('粉丝 2',{exact:true}).click()
  assert.equal(await p.getByText('去回关 ↗').getAttribute('href'),'https://github.com/Xu')
  back()
  await p.getByText('刷新',{exact:true}).click()
  await p.getByText('朋友 2',{exact:true}).waitFor()
  await p.locator('#find input').fill('@Xu')
  await p.locator('#find button').click()
  await p.locator('#match small').waitFor()
  assert.equal(await p.locator('#match small').innerText(),'互相关注')
  assert.equal(await p.locator('#match a').nth(1).getAttribute('href'),'https://xu.github.io/')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.equal(await p.locator('.gh-thread').count(),0)
})

test('公网评论 · 选刊、网站库和大学圈按原站网址严格区分，弹窗关闭后回到当前卡片',async t=>{
  const {p}=await setup(t)
  for(const path of ['index.html','library/','library/#circle=zju']){
    await p.goto(base+path)
    const terms = new Set()
    for(let i=0;i<2;i++){
      const url = await p.locator('#open,#visit').getAttribute('href')
      await p.locator('.gh-comments').click()
      const target = p.frameLocator('.thread-frame').locator('.giscus-frame')
      const params = new URL(await target.getAttribute('src')).searchParams
      assert.equal(params.get('repo'),repo)
      assert.equal(params.get('term'),'Webshow · '+new URL(url).href)
      assert.equal(params.get('strict'),'1')
      assert.equal(params.get('theme'),'light')
      terms.add(params.get('term'))
      await p.locator('.gh-thread button').click()
      assert.equal(await p.locator('#open,#visit').getAttribute('href'),url)
      await p.locator(path.startsWith('library/')?'#random':'#next').click()
    }
    assert.equal(terms.size,2)
  }
})

test('公网评论 · 内嵌页接收父页面已核验的条目，不再下载整份目录；直接打开仍以目录为准',async t=>{
  const {p,files}=await setup(t)
  await p.goto(base+'library/')
  await p.locator('#open[href]').waitFor()
  const url = await p.locator('#open').getAttribute('href')
  const title = await p.locator('#title').innerText()
  files.length = 0
  await p.locator('.gh-comments').click()
  const frame = p.frameLocator('.thread-frame')
  await frame.locator('#links a').waitFor({state:'attached'})
  assert.equal(await frame.locator('#links a').getAttribute('href'),url)
  assert.equal(await frame.locator('#heading').textContent(),title)
  assert.ok(!files.includes('library/sites.js'),'内嵌页不应重新下载整份目录：'+files.join(','))
  await p.locator('.gh-thread button').click()
  await p.goto(base+'index.html')
  await p.locator('#visit[href]').waitFor()
  files.length = 0
  await p.locator('.gh-comments').click()
  await p.frameLocator('.thread-frame').locator('#links a').waitFor({state:'attached'})
  assert.ok(!files.includes('picks.js'),'选刊内嵌页不应重新下载条目表：'+files.join(','))
  await p.locator('.gh-thread button').click()
  await p.goto(base+'community.html?site=optical.toys')
  await p.locator('#links a').waitFor()
  assert.equal(await p.locator('#links a').getAttribute('href'),'https://optical.toys/')
  assert.ok(files.includes('library/sites.js'))
  await p.goto(base+'community.html?site=evil.example&url=https%3A%2F%2Fevil.example%2F&title=%E4%BC%AA%E9%80%A0&checked=2027-01-01')
  await p.getByText('这条收录已过期或不在目录中。').waitFor()
  assert.equal(await p.locator('#links a').count(),0)
})

test('公网评论 · 手工嵌入的同源及跨源页面都必须按目录核对选刊和网站',async t=>{
  const {p,files}=await setup(t)
  const other = 'https://other.example/'
  await p.route(other, r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  for (const parent of [base+'index.html',other]) {
    for (const [key,file,expected] of [
      ['pick=moon','picks.js','https://www.joshworth.com/dev/pixelspace/pixelspace_solarsystem.html'],
      ['site=optical.toys','library/sites.js','https://optical.toys/']
    ]) {
      await p.goto(parent)
      files.length=0
      const src=base+'community.html?'+key+'&url=https://optical.toys/unlisted&title=Fake&checked=2099-01-01'
      await p.evaluate(src=>document.body.append(Object.assign(document.createElement('iframe'),{src,id:'manual'})),src)
      const frame=p.frameLocator('#manual')
      assert.equal(await frame.locator('#links a').getAttribute('href'),expected)
      assert.ok(files.includes(file))
      assert.notEqual(await frame.locator('#heading').textContent(),'Fake')
    }
  }
})

test('网站库 · 快速日期换算与北京时间第 90 天零点的过期判定一致',async t=>{
  const {p}=await setup(t)
  await p.goto(base+'library/')
  const mismatch=await p.evaluate(()=>{
    const dates=new Set([...webshowSites.map(row=>row[6]),...webshowCampuses.flatMap(c=>c.sites.map(s=>s.checked)),
      '0000-01-01','0099-12-31','0100-01-01','2000-02-29','2026-12-31','2027-13-01','invalid'])
    return [...dates].filter(d=>!Object.is(expiryFor(d),Date.parse(d+'T00:00:00+08:00')+90*86400000))
  })
  assert.deepEqual(mismatch,[])
  const cutoff=Date.parse('2027-03-01T00:00:00+08:00')
  for (const delta of [-1,0,1]) {
    await p.clock.setFixedTime(new Date(cutoff+delta))
    assert.equal(await p.evaluate(()=>fresh({expiry:expiryFor('2026-12-01')})),delta<0)
  }
})

test('分享基址 · 公开静态版保持默认地址，正式服注入同源基址并拒绝跨源覆盖',async t=>{
  const b = await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL || undefined})
  const p = await b.newPage({viewport:{width:360,height:800}})
  p.setDefaultTimeout(12000)
  const errors = []
  t.after(async()=>{await b.close();assert.deepEqual(errors,[])})
  p.on('pageerror', e=>errors.push(e.message))
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:undefined})
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copied=text}}})
  })
  const liveOrigin = 'https://live.example'
  await p.route('**/*', async r=>{
    const u = new URL(r.request().url())
    if (u.href.startsWith(base)) {
      let file = u.pathname.slice('/webshow/'.length)
      if (!file || file.endsWith('/')) file += 'index.html'
      if (!/^(library\/)?[\w.-]+$/.test(file)) return r.abort()
      const body = await readFile(new URL('../showcase/'+file,import.meta.url))
      const contentType = {js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html; charset=utf-8'}[file.split('.').pop()]
      return r.fulfill({body,contentType})
    }
    if (u.origin === liveOrigin) {
      if (u.pathname === '/directory.js') {
        const body = await readFile(new URL('../live/public/directory.js',import.meta.url))
        return r.fulfill({body,contentType:'text/javascript'})
      }
      if (u.pathname.startsWith('/showcase/')) {
        let file = u.pathname.slice('/showcase/'.length)
        if (!file || file.endsWith('/')) file += 'index.html'
        if (!/^(library\/)?[\w.-]+$/.test(file)) return r.abort()
        let body = await readFile(new URL('../showcase/'+file,import.meta.url),'utf8')
        if (file.endsWith('index.html')) {
          body = body.replace('<!--webshow:live-head-slot-->','<script defer src="/directory.js"></script>')
        }
        const contentType = {js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html; charset=utf-8'}[file.split('.').pop()]
        return r.fulfill({body,contentType})
      }
    }
    return r.abort()
  })

  for (const [path,expected] of [['index.html',base+'#work-'],['library/',base+'library/#site=']]) {
    await p.goto(base+path)
    await p.locator('#share').click()
    const copied = await p.evaluate(()=>window.__copied)
    assert.ok(copied.startsWith(expected),`公开版应使用默认分享基址，实际为 ${copied}`)
    await p.evaluate(()=>{window.webshowShareBase='https://evil.example/showcase/'})
    await p.locator('#share').click()
    const fallback = await p.evaluate(()=>window.__copied)
    assert.ok(fallback.startsWith(expected),`跨源覆盖应被拒绝并回退，实际为 ${fallback}`)
  }

  for (const [path,expected] of [
    ['/showcase/index.html',liveOrigin+'/showcase/#work-'],
    ['/showcase/library/index.html',liveOrigin+'/showcase/library/#site=']
  ]) {
    await p.goto(liveOrigin+path)
    await p.locator('#share').click()
    const copied = await p.evaluate(()=>window.__copied)
    assert.ok(copied.startsWith(expected),`正式服应使用同源规范基址，实际为 ${copied}`)
  }
})
