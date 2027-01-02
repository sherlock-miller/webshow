'use strict'

const campuses = typeof webshowCampuses === 'undefined' ? [] : webshowCampuses

// Only catalogue hosts can be selected. Shared lists never supply URLs, school
// affiliations, or titles for individual sites. No profile or membership is created.
function createCircles() {
  const key = 'webshow-circles-v1'
  const schools = new Map(campuses.map(c=>[c.id,c]))
  const limit = 24
  let current, inHub, mine = false, activeCity = ''
  const stored = new Map()
  const cityBar = node('div', '')
  cityBar.id = 'cityFilters'
  cityBar.setAttribute('role', 'group')
  cityBar.setAttribute('aria-label', '按城市筛选')
  el('circleTools').after(cityBar)
  const params = (c=current) => new URLSearchParams(!c ? {} : c.id ? {circle:c.id} :
    {list:c.name,hosts:c.hosts.join(',')})
  const hash = c => '#'+params(c)
  const nameOf = raw => raw?.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,28)
  function parse(p) {
    if (p.has('circle')) return schools.get(p.get('circle'))
    const name = nameOf(p.get('list'))
    if (!name) return
    const hosts = [...new Set((p.get('hosts') || '').split(',',limit).filter(h=>byHost.has(h)))]
    if (hosts.length) return {name, hosts}
  }
  function pool(c=current) {
    if (!c) return all
    const sites = c.id ? c.sites.map(s=>byHost.get(new URL(s.url).hostname.replace(/^www\./,''))) :
      c.hosts.map(h=>byHost.get(h))
    return sites.filter(s=>s && fresh(s) && (!c.id || s.campus === c))
  }
  function readPins() {
    try {
      const pins = JSON.parse(localStorage.getItem(key))
      if (!Array.isArray(pins)) return
      stored.clear()
      for (const value of pins) {
        if (typeof value !== 'string' || !value.startsWith('#')) continue
        const c = parse(new URLSearchParams(value.slice(1)))
        if (c) stored.set(hash(c),c)
      }
    } catch { /* Storage is optional. */ }
  }
  function showResources() {
    const box=el('campusResources')
    const links=[]
    for (const r of current?.resources || []) {
      const expires=expiryFor(r.checked)
      if (!(expires>Date.now())) continue
      const a=node('a','',r.title+' ↗')
      a.href=r.url
      a.target='_blank'
      a.rel='noopener noreferrer external'
      a.onclick=e=>{
        if (expires<=Date.now()) { e.preventDefault(); showResources() }
      }
      links.push(a)
    }
    box.hidden=!links.length
    box.replaceChildren('继续逛友链和资料',...links)
  }
  readPins()
  function persist(message) {
    try {
      localStorage.setItem(key,JSON.stringify([...stored.keys()]))
      notify(message)
    } catch { notify('无法写入浏览器，请分享链接保存这个圈子。') }
  }
  function syncPin() {
    const pinned = stored.has(hash(current))
    el('pinCircle').setAttribute('aria-pressed',pinned)
    el('pinCircle').textContent=pinned?'已收藏圈子':'收藏圈子'
    el('editCircle').hidden=!!current.id
    el('editCircle').textContent=pinned?'编辑圈子':'另存为我的圈子'
  }
  el('pinCircle').onclick=()=>{
    if (!stored.delete(hash(current))) stored.set(hash(current),current)
    syncPin()
    persist(stored.has(hash(current))?'已存入本浏览器的「我的圈子」':'已从「我的圈子」移除')
  }
  el('shareCircle').onclick=()=>shareLink(hash(current),current.name,'圈子')
  function suggest(name) {
    const query = new URLSearchParams({
      title:'[大学圈推荐] '+name,
      body:'学校名称：'+name+'\n网站名及公开网址：\n作者公开说明学校的页面：\n推荐从哪里开始看：\n\n请勿提供证件、私聊或私人联系方式。'
    })
    return 'https://github.com/sherlock-miller/webshow/issues/new?'+query
  }
  el('suggestCampus').href=suggest('')
  function renderCities() {
    if (mine) {
      cityBar.hidden = true
      return
    }
    const counts = new Map()
    for (const c of campuses) {
      if (!c.city || !pool(c).length) continue
      counts.set(c.city, (counts.get(c.city) || 0) + 1)
    }
    if (activeCity && !counts.has(activeCity)) activeCity = ''
    cityBar.hidden = !counts.size
    if (!counts.size) return
    const cities = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const makeChip = (city, label) => {
      const b = button('', label, () => {
        activeCity = activeCity === city ? '' : city
        renderHub()
      })
      b.dataset.city = city
      b.setAttribute('aria-pressed', String(activeCity === city))
      return b
    }
    cityBar.replaceChildren(
      makeChip('', '全部城市'),
      ...cities.map(([city, n]) => makeChip(city, city + ' · ' + n))
    )
  }
  function renderHub() {
    renderCities()
    const query=normalize(el('circleQuery').value).split(/\s+/).filter(Boolean)
    const entries=mine ? [...stored.values()] : campuses
    const tiles=[]
    let total=0, count=0
    for (const c of entries) {
      const sites=pool(c)
      if (!sites.length) continue
      count++
      total+=sites.length
      if (!mine && activeCity && c.city !== activeCity) continue
      const terms=normalize([c.name,c.id,c.aliases,c.city].join(' '))
      const matched=sites.filter(s=>query.every(w=>terms.includes(w) || termsOf(s).includes(w)))
      if (!matched.length) continue
      const tile=node('a','circle-tile')
      tile.href=hash(c)+(matched.length<sites.length?'&site='+matched[0].host:'')
      const art=node('div','campus-art')
      art.innerHTML=campusPrint(c.id)
      art.append(node('b','',c.id?.toUpperCase() || 'WEB'),node('span','',c.city || '个人圈子'))
      const line=node('div','head')
      line.append(node('h2','',c.name),node('span','',sites.length+' 站 →'))
      const examples=matched.slice(0,2).map(s=>s.title).join(' · ')
      tile.append(art,line,node('p','',examples))
      tiles.push(tile)
    }
    el('circleGrid').replaceChildren(...tiles)
    el('campusTotal').textContent=mine?'本浏览器保存的圈子':count+' 所大学 · '+total+' 个站点'
    el('circleCount').textContent=!tiles.length ?
      (query.length || activeCity)?'没有匹配的圈子，试试学校简称或站名。':mine?'还没收藏圈子。进入大学圈收藏，或创建自己的圈子。':'大学圈正在复查，暂时没有可用条目。' :
      mine?'我的圈子 · '+tiles.length:'Webshow 内置 · '+tiles.length+' 个大学圈'
  }
  el('circleQuery').oninput=renderHub
  el('backBrowse').onclick=e=>{
    e.preventDefault()
    el(inHub?'circleQuery':'q').focus()
  }
  el('circlesNav').onclick=()=>{
    mine=false
    activeCity=''
    el('mine').setAttribute('aria-pressed','false')
    el('circleQuery').value=''
    if (inHub) renderHub()
    window.scrollTo(0,0)
  }
  el('mine').onclick=()=>{
    mine=!mine
    activeCity=''
    el('mine').setAttribute('aria-pressed',mine)
    el('circleQuery').value=''
    renderHub()
  }
  function restore(p) {
    if (editor.open) editor.close()
    current=p.has('circles') ? null : parse(p)
    const invalid=!current && (p.has('circle') || p.has('list'))
    inHub=p.has('circles') || invalid
    const on=!!(inHub || current)
    el('circlesHub').hidden=!inHub
    el('libraryMast').hidden=el('browse').hidden=inHub
    el('libraryNav').hidden=!on
    el('aboutNav').hidden=on
    el('circleBar').hidden=!current
    el('circleNotice').hidden=!current
    el('source').hidden=!!current?.id
    el('q').placeholder=current?'在圈内搜站名、域名或主题':'搜站名、域名或主题'
    el('circlesNav').classList.toggle('active',on)
    const title=inHub?'大学圈':current?.name || '网站库'
    document.title=title+(current?' · '+(current.id?'大学圈':'个人圈子'):'')+' · Webshow'
    el('libraryTitle').replaceChildren(title,node('span','','。'))
    el('exitFlow').textContent=current?'← 返回圈子':'← 网站库'
    if (inHub) {
      renderHub()
      if (invalid) notify('这个圈子不存在或链接已失效。')
    } else if (current) {
      syncPin()
      el('circleType').textContent=current.id?'Webshow 内置 · '+current.id.toUpperCase():'个人圈子'
      el('circleNotice').textContent=current.id?'按作者公开介绍收录，学校与在读状态未经认证。':'来自个人分享，站点选自 Webshow 网站库。'
      el('suggestSite').hidden=!current.id
      if (current.id) el('suggestSite').href=suggest(current.name)
    }
    if (on || p.has('library')) window.scrollTo(0,0)
  }
  window.addEventListener('storage',event=>{
    if (event.key!==key && event.key!==null) return
    stored.clear()
    readPins()
    if (inHub) renderHub()
    if (current) syncPin()
  })

  const editor=el('circleEditor')
  let selection, editing
  function edit(c) {
    editing=c && stored.has(hash(c)) ? hash(c) : null
    selection=new Set(c ? pool(c).map(s=>s.host) : [])
    el('circleName').value=c?.name || ''
    el('circleName').setCustomValidity('')
    el('siteQuery').value=''
    el('editorTitle').textContent=editing?'编辑圈子':'创建圈子'
    drawChoices()
    editor.showModal()
    el('circleName').focus()
  }
  function drawChoices() {
    const words=normalize(el('siteQuery').value).split(/\s+/).filter(Boolean)
    const list=el('siteChoices')
    const selected=el('circleSelection')
    function toggle(host) {
      if (!selection.delete(host)) selection.add(host)
      const index=[...list.children].indexOf(document.activeElement)
      drawChoices()
      if (index>=0) list.children[index]?.focus({preventScroll:true})
    }
    const options=[]
    const candidates=words.length ? all : new Set([...saved].map(h=>byHost.get(h)).concat(...campuses.map(pool),all))
    for (const site of candidates) {
      if (!site || !fresh(site) || !words.every(w=>termsOf(site).includes(w))) continue
      const on=selection.has(site.host)
      const b=button('','',()=>toggle(site.host))
      b.append(node('strong','',site.title),node('span','',site.host))
      b.setAttribute('aria-pressed',on)
      b.disabled=!on && selection.size>=limit
      options.push(b)
      if (options.length===12) break
    }
    list.replaceChildren(...options)
    if (!options.length) list.textContent='没有匹配的站点。可先通过「推荐网站」申请收录。'
    selected.replaceChildren(...[...selection].map(h=>button('',byHost.get(h).title+' ×',()=>toggle(h))))
    el('selectionCount').textContent='已选 '+selection.size+' / '+limit+' 站'
    el('saveCircle').disabled=!selection.size
  }
  el('createCircle').onclick=()=>edit()
  el('editCircle').onclick=()=>edit(current)
  el('closeEditor').onclick=()=>editor.close()
  el('siteQuery').oninput=drawChoices
  el('siteQuery').onkeydown=e=>{ if (e.key==='Enter') e.preventDefault() }
  el('circleName').oninput=e=>e.target.setCustomValidity('')
  el('circleForm').onsubmit=e=>{
    e.preventDefault()
    const name=nameOf(el('circleName').value)
    if (!name) {
      el('circleName').setCustomValidity('请填写圈子名称。')
      el('circleName').reportValidity()
      return
    }
    const hosts=[...selection].filter(h=>fresh(byHost.get(h)))
    if (!hosts.length) { selection.clear(); drawChoices(); return }
    const c={name,hosts}
    if (editing) stored.delete(editing)
    stored.set(hash(c),c)
    editor.close()
    persist('已保存到本浏览器的「我的圈子」')
    if (location.hash!==hash(c)) location.hash=hash(c)
    else syncPin()
  }
  return {restore, params, pool, renderHub, showResources, get current(){return current},get inHub(){return inHub}}
}

// Original campus prints. Geometry and colours are local constants, never URL data.
function campusPrint(id) {
  const palette = {
    zju:['#98d8ff',0],pku:['#ffac96',1],thu:['#c7b1fa',2],
    sjtu:['#ffcf7b',3],fdu:['#9ee2c6',4],nju:['#f3b7e2',5],
    ustc:['#afbcff',6],xjtu:['#f3c69b',7],hit:['#b9f783',8],
    hust:['#f6a9c0',9],buaa:['#8fd0d8',10],uestc:['#dce38d',11],
    seu:['#b9a2e6',12],whu:['#ffbfa3',13],sysu:['#b4e8a0',14],
    scu:['#f8b89b',0],nku:['#b7d8f7',1],tju:['#9fd9d2',2],
    bnu:['#d8c2f8',3],tongji:['#a6e2b4',4],xmu:['#f7d996',5],
    sdu:['#c5cbff',6],csu:['#f5b5cb',7],jlu:['#bde89a',8],
    dlut:['#9cd6f0',9],nwpu:['#c8d4f2',10],bit:['#e5df91',11],
    ecnu:['#f3bfde',12],ruc:['#f6b4ab',13],scut:['#a8e3cb',14]
  }
  const [color,type]=palette[id] || ['#a3e6df',1]
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const tree=x=>'<path d="M'+x+' 108v-34m-10 10 10 10 10-12"/><path d="M'+x+' 90c-30 0-12-40 0-46 12 6 30 46 0 46z" fill="none"/>'
  const windows=repeat(8,i=>'<path d="M'+(159+i*23)+' 101V82a6 6 0 0 1 12 0v19Z" fill="#192829"/>')
  const tower=[
    '<path d="M219 107V39h52v68M216 39h58v-6h-58zM220 33l25-16 25 16Z"/><circle cx="245" cy="52" r="8"/><path d="M245 47v5l4 2M230 107V70h30v37M240 70v37m10 0V70"/>',
    '<path d="M202 107V57h86v50M195 57q19-3 28-19h44q9 16 28 19zM212 38q26-7 33-22 7 15 33 22zM205 63h80M220 107V84a25 18 0 0 1 50 0v23M211 76v23m68-23v23"/>',
    '<path d="M199 107V55h92v52M194 53l51-24 51 24v5H194ZM219 48l26-12 26 12Z"/><path d="M206 102V64h78v38Z" fill="#192829"/>'+repeat(6,i=>'<path d="M'+(205+i*15)+' 60h6v44h-6z"/>'),
    '<path d="M193 107V50h104v57M189 50h112V39h-27v-7h-58v7h-27ZM218 107V74a27 18 0 0 1 54 0v33"/>'+repeat(2,i=>'<path d="M'+(200+i*79)+' 107V76a5 5 0 0 1 10 0v31"/>'),
    '<path d="M205 107V18h33v47h14V18h33v89M201 18h37m14 0h37M220 107V78h50v29"/>'+repeat(7,i=>'<path d="M211 '+(26+6*i)+'h21m26 0h21"/>'),
    '<path d="M211 107V54h68v53M195 54q15-1 29-22h42q14 21 29 22ZM222 32q10 0 23-18 13 18 23 18ZM217 61h56M228 107V72h34v35M245 72v35"/><circle cx="245" cy="45" r="5"/>',
    '<path d="M204 107V61h82v46M210 61a35 35 0 0 1 70 0ZM245 26v-8M220 61q0-27 25-35 25 8 25 35ZM241 28v32M249 28v32M204 69h82"/>'+repeat(6,i=>'<path d="M'+(213+12*i)+' 76v25"/>'),
    '<path d="M207 107V43h76v64M202 43l13-16h60l13 16zM207 50h76M216 107V57h58v50M225 107V82a20 20 0 0 1 40 0v25"/><path d="M222 34h46M215 38h60"/>',
    '<path d="M201 107V50h18V31h16v-8h20v8h16v19h18v57M245 23V8M209 55h72M223 107V68h44v39M232 68v39M245 68v39M258 68v39"/><circle cx="245" cy="42" r="8"/><path d="M245 37v5l4 2"/>',
    '<path d="M200 107V62h30V34h34v28h30v45M196 62h38M230 34h34M236 44h22m-22 8h22m-22 8h22M232 107V82a14 12 0 0 1 28 0v25"/>',
    '<path d="M203 107V64h84v43M198 64l24-12h48l24 12zM222 52a24 22 0 0 1 48 0zM246 30v-8M234 107V86a12 12 0 0 1 24 0v21"/>',
    '<path d="M210 107V70h22V46h28v24h22v37M206 70h30M232 46h28M246 46V22M240 28h12M243 34h6M236 107V82h20v25"/>',
    '<path d="M198 107V56h96v51M194 56l50-22 50 22v4H194zM214 54l32-14 32 14z"/>'+repeat(6,i=>'<path d="M'+(206+i*16)+' 62v45"/>')+'<path d="M236 107V80a10 10 0 0 1 20 0v27"/>',
    '<path d="M200 107V64h92v43M192 64q10-2 16-14h76q6 12 16 14zM216 50q8-2 12-12h36q4 10 12 12zM240 38v-6M210 107V64m72 0v43M232 107V82a14 12 0 0 1 28 0v25"/>',
    '<path d="M200 107V40h12v67M248 107V40h12v67M188 40h84v-8H188zM196 32h76M212 107V74a34 24 0 0 1 68 0v33M226 32V20h38v12"/>'
  ][type]
  return '<svg viewBox="0 0 360 124" aria-hidden="true"><rect width="360" height="124" fill="'+color+'"/>'+
    '<circle cx="305" cy="43" r="29" fill="#fff9df"/><g fill="none" stroke="#192829" stroke-width="1.7" stroke-linejoin="round">'+
    '<path d="M0 108h360M0 115h360M139 35q6-1 9 5 2-6 9-5m6-10q6-1 9 5 2-6 9-5M123 104q0-26 22-19M0 100h100"/>'+
    '<g fill="'+color+'"><path d="M151 108V68h188v40M145 68l14-11h172l14 11Z"/>'+windows+tower+'</g>'+
    tree(133)+tree(348)+'<path d="M104 108q-1-14 15-12 10-12 22-1 15-1 17 13m168 0q5-15 16-10 7-9 18-5" fill="#192829"/></g></svg>'
}
