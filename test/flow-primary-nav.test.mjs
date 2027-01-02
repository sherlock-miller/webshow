import assert from 'node:assert/strict'
import {test} from 'node:test'
import {chromium} from 'playwright'

const index=new URL('../showcase/library/index.html',import.meta.url).href

async function setup(t) {
  const browser=await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL||undefined})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true})
  page.setDefaultTimeout(7000)
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  await page.context().route(/^https?:/,route=>{requests.push(route.request().url());return route.abort()})
  t.after(()=>{assert.deepEqual(errors,[]);assert.deepEqual(requests,[])})
  return page
}

test('连续逛首屏导航可见，网站库与选刊一步可达',async t=>{
  const page=await setup(t)
  await page.setViewportSize({width:390,height:844})
  await page.goto(index)
  assert.equal(await page.locator('.brand').evaluate(a=>a.href),new URL('../',index).href)
  await page.click('#flowNavLink')
  await page.waitForSelector('#flowBar')
  for(const selector of ['#flowCurrent','#exitFlow','#flowEdition','#scope','#tune','#flowHelp','#backSite','#nextSite'])
    assert.equal(await page.isVisible(selector),true,selector)
  assert.equal(await page.getAttribute('#flowCurrent','aria-current'),'page')
  assert.equal(new URL(await page.getAttribute('#flowEdition','href'),page.url()).pathname,new URL(index).pathname.replace('library/',''))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.click('#exitFlow')
  assert.equal(await page.isVisible('#browse'),true)
  assert.equal(await page.isVisible('#flowNavLink'),true)
  await page.click('#flowNavLink')
  await page.waitForSelector('#flowBar')
  await page.click('#flowEdition')
  await page.waitForURL(url=>url.pathname===new URL(index).pathname.replace('library/',''))
  assert.equal(new URL(page.url()).hash,'')
})

test('连续逛触屏布局在五档宽度无横向溢出，帮助面板不挡换站按钮',async t=>{
  const page=await setup(t)
  await page.goto(index+'#flow=1')
  await page.evaluate(()=>{
    const select=document.createElement('select')
    select.dataset.appearance=''
    select.add(new Option('跟随系统'))
    document.querySelector('#flowBar').append(select)
    for(const label of ['发现','收藏','投稿','账号']) {
      const a=document.createElement('a')
      a.textContent=label
      a.href='#'
      document.querySelector('#accountNav').append(a)
    }
  })
  for(const width of [320,390,768,1280,1707]) {
    await page.setViewportSize({width,height:700})
    const result=await page.evaluate(()=>({
      unobstructed:[...document.querySelectorAll('#flowBar a,#flowBar select,#flowBar button')].every(el=>{
        const r=el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),
      viewport:document.documentElement.scrollWidth<=innerWidth,
      controls:['flowBar','spot','flowNav'].every(id=>{
        const node=document.getElementById(id),r=node.getBoundingClientRect()
        return node.scrollWidth<=node.clientWidth+1 && r.left>=-1 && r.right<=innerWidth+1
      }),
      visible:['exitFlow','flowEdition','tune','flowHelp','backSite','nextSite'].every(id=>{
        const node=document.getElementById(id),r=node.getBoundingClientRect()
        return r.width>0 && r.height>0
      })
    }))
    assert.deepEqual(result,{unobstructed:true,viewport:true,controls:true,visible:true},width+'px')
  }
  await page.setViewportSize({width:320,height:700})
  await page.click('#flowHelp')
  const overlaps=await page.evaluate(()=>{
    const panel=document.getElementById('flowShortcuts').getBoundingClientRect()
    return ['backSite','nextSite'].some(id=>{
      const r=document.getElementById(id).getBoundingClientRect()
      return panel.left<r.right && panel.right>r.left && panel.top<r.bottom && panel.bottom>r.top
    })
  })
  assert.equal(overlaps,false)
  await page.click('#nextSite')
  assert.ok(await page.getAttribute('#open','href'))
})
