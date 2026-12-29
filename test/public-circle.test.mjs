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
  const context = await b.newContext({viewport:{width:360,height:800}})
  const p = await context.newPage()
  p.setDefaultTimeout(12000)
  const errors = [], reads = []
  t.after(async()=>{await b.close();assert.deepEqual(errors,[])})
  p.on('pageerror', e=>errors.push(e.message))
  let mutual = false
  const a = {id:123,login:'Li'}, z = {id:345,login:'Xu'}
  await context.route('**/*', async r=>{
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
  return {p,reads,back:()=>{mutual=true}}
}

test('公开浏览 · 同时打开两页时收藏不会相互覆盖，取消收藏会更新另一页的列表',async t=>{
  const {p}=await setup(t)
  const other=await p.context().newPage()
  for (const [path,second,button,list,rows] of [
    ['','#work-wave','#save','#filters [data-group="收藏"]','#cards button'],
    ['library/','#site=nipponcolors.com','#bookmark','#favorites','#grid article']
  ]) {
    await p.goto(base+path)
    await other.goto(base+path+second)
    await p.click(button)
    await other.click(button)
    await p.click(list)
    await p.locator(rows).nth(1).waitFor({timeout:2500})
    assert.equal(await p.locator(rows).count(),2)
    await other.click(button)
    await p.locator(rows).nth(1).waitFor({state:'detached',timeout:2500})
    assert.equal(await p.locator(rows).count(),1)
    await other.goto(base+path)
    assert.equal(await other.getAttribute(button,'aria-pressed'),'true')
    await other.click(button)
    await p.locator(rows).first().waitFor({state:'detached',timeout:2500})
    assert.equal(await p.getAttribute('#visit,#open','href'),null)
  }
})

test('连续逛 · 两个标签页同步喜欢和跳过，回看各自的记录并尊重收藏范围',async t=>{
  const {p}=await setup(t)
  const other=await p.context().newPage()
  const library=base+'library/'
  await p.goto(library+'#site=optical.toys')
  await other.goto(library+'#site=nipponcolors.com')
  await p.click('#bookmark')
  await other.click('#bookmark')
  await p.click('#enterFlow')
  await other.click('#enterFlow')
  await p.click('#like')
  await other.click('#like')
  await p.click('#flowRecords')
  const views=p.locator('#recordViews')
  await views.getByRole('button',{name:'喜欢 2'}).waitFor({timeout:1800})
  assert.equal(await p.locator('#recordList .record').count(),1)
  await views.getByRole('button',{name:'喜欢 2'}).click()
  assert.equal(await p.locator('#recordList .record').count(),2)
  await other.click('#less')
  await views.getByRole('button',{name:'已跳过 1'}).waitFor({timeout:1800})
  assert.equal(await p.locator('#recordList .record').count(),1)
  await p.keyboard.press('Escape')
  await p.click('#exitFlow')
  await p.click('#favorites')
  await p.click('#records')
  assert.equal(await p.locator('#recordList .record').count(),1)
  await other.goto(library+'#site=optical.toys')
  await other.click('#bookmark')
  await p.locator('#grid article').nth(1).waitFor({state:'detached',timeout:1800})
  assert.equal(await p.locator('#recordList .record').count(),0)
  await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#open','href'),'https://nipponcolors.com/')
})

test('公网圈子 · 只接受对应 giscus 窗口的授权身份，互关显示、回关刷新与个人网站',async t=>{
  const {p,reads,back}=await setup(t)
  await p.goto(base+'community.html')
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

test('公网评论 · 两个入口按原站网址严格区分，弹窗关闭后回到当前卡片',async t=>{
  const {p}=await setup(t)
  for(const path of ['','library/']){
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
      terms.add(params.get('term'))
      await p.locator('.gh-thread button').click()
      assert.equal(await p.locator('#open,#visit').getAttribute('href'),url)
      await p.locator(path?'#random':'#next').click()
    }
    assert.equal(terms.size,2)
  }
})
