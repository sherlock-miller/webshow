import assert from 'node:assert/strict'
import {test} from 'node:test'
import {chromium} from 'playwright'

const index=new URL('../showcase/library/index.html',import.meta.url).href
const dark={paper:'#191a17',panel:'#242520',light:'#f4efdf',rule:'#f4efdf',mute:'#c4bfaf',edge:'#958f7f',line:'#49493f',accent:'#abe49d',green:'#b9f783',onGreen:'#14200e'}

async function setup(t) {
  const browser=await chromium.launch({channel:process.env.WEBSHOW_BROWSER_CHANNEL||undefined})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true})
  page.setDefaultTimeout(7000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  await page.context().route(/^https?:/,r=>{errors.push(r.request().url());return r.abort()})
  t.after(()=>assert.deepEqual(errors,[]))
  await page.goto(index)
  await page.waitForFunction(()=>document.querySelectorAll('#grid .entry').length>0)
  return page
}

async function useDarkPalette(page) {
  await page.evaluate(values=>{
    const root=document.documentElement
    for(const [name,value] of Object.entries(values)) root.style.setProperty('--'+name,value)
  },{paper:dark.paper,panel:dark.panel,light:dark.light,rule:dark.rule,mute:dark.mute,edge:dark.edge,line:dark.line,accent:dark.accent,green:dark.green,'on-green':dark.onGreen})
}

test('网站库与大学圈 · 共享配色变量下正文、筛选、活动项和学校卡片保持可读',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:760})
  assert.equal(await p.locator(':root').evaluate(e=>getComputedStyle(e).getPropertyValue('--soft').trim()),'#6b665c')
  await useDarkPalette(p)
  assert.equal(await p.locator(':root').evaluate(e=>getComputedStyle(e).getPropertyValue('--soft').trim()),dark.mute)
  assert.equal(await p.locator('.entry p').first().evaluate(e=>getComputedStyle(e).color),'rgb(196, 191, 175)')
  assert.equal(await p.locator('.tools select').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(36, 37, 32)')
  const contrast=await p.locator('.entry p').first().evaluate(e=>{
    const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
    const luminance=value=>{const [r,g,b]=rgb(value);return .2126*r+.7152*g+.0722*b}
    const a=luminance(getComputedStyle(e).color),b=luminance(getComputedStyle(document.documentElement).backgroundColor)
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  })
  assert.ok(contrast>=4.5,'secondary directory text contrast is '+contrast.toFixed(2)+':1')
  assert.equal(await p.locator('#q').evaluate(e=>getComputedStyle(e,'::placeholder').color),'rgb(196, 191, 175)')
  await p.locator('#q').evaluate(e=>e.focus({focusVisible:true}))
  assert.equal(await p.locator('#q').locator('..').evaluate(e=>getComputedStyle(e).borderColor),'rgb(244, 239, 223)')
  await p.fill('#q','ZJU Muchili')
  assert.equal(await p.locator('#grid .entry').count(),1)
  await p.fill('#q','')
  await p.locator('#topics button').nth(1).click()
  assert.equal(await p.locator('#topics button').nth(1).getAttribute('aria-pressed'),'true')
  await p.goto(index+'#circle=zju')
  await p.waitForFunction(()=>circles.current?.id==='zju')
  await useDarkPalette(p)
  assert.equal(await p.locator('.entry p').first().evaluate(e=>getComputedStyle(e).color),'rgb(196, 191, 175)')
  await p.goto(index+'#circles')
  assert.equal(await p.locator('#circlesNav').evaluate(e=>getComputedStyle(e).color),'rgb(171, 228, 157)')
  assert.ok(await p.locator('.campus-art').count()>0)
  assert.equal(await p.locator('.circle-tile h2').first().evaluate(e=>getComputedStyle(e).color),'rgb(244, 239, 223)')
  for(const width of [320,390,768,1280,1707]) {
    await p.setViewportSize({width,height:844})
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'university circles overflow at '+width)
  }
})

test('个人圈编辑器 · 夜间输入、候选项、选中项与焦点可见且切色不丢状态',async t=>{
  const p=await setup(t)
  await p.setViewportSize({width:320,height:700})
  await p.goto(index+'#circles')
  await p.click('#createCircle')
  await p.fill('#circleName','社团网站')
  await p.fill('#siteQuery','muchili')
  const choice=p.locator('#siteChoices button').first()
  await choice.waitFor()
  await useDarkPalette(p)
  assert.equal(await p.locator('#circleEditor input').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(25, 26, 23)')
  assert.equal(await p.locator('#circleEditor label').first().evaluate(e=>getComputedStyle(e).color),'rgb(196, 191, 175)')
  assert.equal(await p.locator('#siteQuery').evaluate(e=>getComputedStyle(e,'::placeholder').color),'rgb(196, 191, 175)')
  assert.equal(await p.locator('#saveCircle').isDisabled(),true)
  await p.locator('#circleName').evaluate(e=>e.focus({focusVisible:true}))
  assert.equal(await p.locator('#circleName').evaluate(e=>getComputedStyle(e).outlineStyle),'solid')
  await choice.click()
  assert.equal(await p.locator('#circleSelection button').count(),1)
  assert.equal(await p.locator('#circleSelection button').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(185, 247, 131)')
  await choice.hover()
  assert.equal(await choice.evaluate(e=>getComputedStyle(e).color),'rgb(20, 32, 14)')
  assert.equal(await choice.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(185, 247, 131)')
  assert.equal(await p.inputValue('#circleName'),'社团网站')
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await p.keyboard.press('Escape')
})
