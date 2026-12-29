'use strict'
// The dataset contains plain text, never markup. The only SVG shapes used here are local paths.
const el = id => document.getElementById(id)
const sources = {
  W: 'W3Cay', R: 'Wander', C: '中文独立博客', H: 'Show HN',
  D: '中国独立开发者', T: '开往',
  A: 'Awesome 合集', L: '1MB Club', K: 'Kagi Small Web'
}
const themes = {
  '互动游戏': ['#c0f789', 'M5 9h14l3 10-6-3H8l-6 3zM8 11v4m-2-2h4m5 1h1m1-3h1'],
  '设计创作': ['#ffab94', 'M12 3a5 5 0 1 0 0 10 5 5 0 1 0 0-10M6 10a5 5 0 1 0 6 7 5 5 0 1 0 6-7'],
  '地图旅行': ['#91d7fa', 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15'],
  '科学教育': ['#c8b3ff', 'M12 3a9 9 0 1 0 9 9M4 14C-5 25 23 13 22 7q0-2-4-1M17 2v6m-3-3h6'],
  '实用工具': ['#ffdb80', 'M5 21l-2-2 9-9a6 6 0 0 1 7-7l-4 4 2 2 4-4a6 6 0 0 1-7 7z'],
  '音乐影像': ['#ffaed9', 'M9 17V6l11-3v11M9 10l11-3M9 17a3 3 0 1 0-6 0 3 3 0 1 0 6 0M20 14a3 3 0 1 0-6 0 3 3 0 1 0 6 0'],
  '硬件工程': ['#94ddc5', 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3'],
  '编程技术': ['#9dbfff', 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18'],
  '人文阅读': ['#f2ce94', 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15'],
  '生活随笔': ['#ffb57a', 'M3 8h15v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM18 10a3 3 0 1 1 0 6M7 2v3m4-3v3m4-3v3'],
  '独立博客': ['#a3e6df', 'M4 4h16v16H4zM8 9h8m-8 4h8m-8 4h4'],
  '个人主页': ['#e4bdfe', 'M3 11l9-8 9 8v10h-6v-7H9v7H3z']
}

const size = 24
const storageKey = 'webshow-library-saves-v1'
const base = 'https://sherlock-miller.github.io/webshow/library/'
const format = n => n.toLocaleString('en-US')
const normalize = s => s.normalize('NFKC').toLowerCase().trim()
const fresh = site => site.expiry > Date.now()
const byHost = new Map()
let all = []
let bookmarks, saved
let items = [], featured, topic = '', onlySaved = false, guided = false, page = 1
const seen = new Set()
let timer, stream, returnPoint
function notify(text) {
  el('toast').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => { el('toast').textContent = '' }, 2800)
}

function node(tag, cls, text) {
  const element = document.createElement(tag)
  if (cls) element.className = cls
  if (text) element.textContent = text
  return element
}
function button(cls, label, click) {
  const b = node('button', cls, label)
  b.type = 'button'
  b.onclick = click
  return b
}
function localArt(site, full) {
  const [color, icon] = themes[site.topic]
  return full ? coverFor(site,color) :
    '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="'+icon+'"/></svg>'
}

function readCatalogue() {
  if (typeof webshowSites === 'undefined') {
    el('size').textContent = '网站库加载失败，请刷新重试。'
    el('browse').hidden = true
    return false
  }
  for (const [url,title,category,lang,source,ref,date,tags,note] of webshowSites) {
    const dest = new URL(url)
    if (dest.protocol !== 'https:' || dest.username || dest.password || dest.port || dest.search || dest.hash || !Object.hasOwn(themes,category) || !Object.hasOwn(sources,source)) continue
    const host = dest.hostname.replace(/^www\./,'')
    const site = {url,title,topic:category,lang,source,ref,date,tags,note,host,
      expiry: Date.parse(date+'T00:00:00+08:00') + 90*86400000,
      terms: normalize([url,title,category,lang,sources[source],...tags,note].join(' '))}
    if (fresh(site)) byHost.set(host,site)
  }
  all = [...byHost.values()]
  bookmarks = localBookmarks(storageKey,host=>byHost.has(host),refreshSaves)
  saved = bookmarks.values
  for (const lang of ['中文','英文','其他']) el('lang').add(new Option(lang,lang))
  for (const [code,name] of Object.entries(sources)) el('source').add(new Option(name,code))
  for (const label of ['',...Object.keys(themes)]) {
    const b = button('',label || '全部',() => { topic = label; filter() })
    b.value = label
    el('topics').append(b)
  }
  return true
}
function updateAddress() {
  const params = new URLSearchParams()
  for (const [k,v] of Object.entries({q:el('q').value,lang:el('lang').value,source:el('source').value,
      topic,guided:guided?'1':'',fav:onlySaved?'1':'',page:page>1?page:'',site:featured?.host,flow:stream?.active?'1':''})) {
    if (v) params.set(k,v)
  }
  try { history.replaceState({returnPoint},'',location.pathname+location.search+(params.size?'#'+params:'')) } catch { /* file preview */ }
}
function revealTopic() {
  const rail = el('topics')
  const expanded = rail.classList.contains('expanded')
  const toggle = el('expandTopics')
  // Keep whole labels visible at both edges, with room for four Chinese characters.
  const topicWidth = 74
  toggle.hidden = !expanded && rail.parentElement.clientWidth >= rail.childElementCount * topicWidth
  const columns = Math.max(1, Math.floor(rail.clientWidth / topicWidth))
  rail.style.setProperty('--topic-columns', Math.min(rail.childElementCount, columns))
  toggle.setAttribute('aria-expanded',expanded)
  toggle.setAttribute('aria-label',expanded?'收起主题':'展开全部主题')
  const selected=rail.querySelector('[aria-pressed=true]')
  if (selected && !expanded) {
    const left = selected.offsetLeft
    if (left<rail.scrollLeft || left+selected.offsetWidth>rail.scrollLeft+rail.clientWidth)
      rail.scrollLeft=left-(rail.clientWidth-selected.offsetWidth)/2
  }
}
function restore() {
  const params = new URLSearchParams(selectionHash().slice(1))
  stream.leave(false)
  el('q').value = (params.get('q') || '').slice(0,120)
  for (const k of ['lang','source']) el(k).value = params.get(k) || ''
  topic = Object.hasOwn(themes,params.get('topic')) ? params.get('topic') : ''
  onlySaved = params.get('fav')==='1'
  guided = params.get('guided')==='1'
  const host = params.get('site')
  returnPoint = history.state?.returnPoint
  filter(byHost.get(host), Number(params.get('page')) || 1, false)
  if (params.get('flow')==='1') stream.enter(host ? featured : null, {resume:true})
  if (['#about','#browse'].includes(location.hash)) el(location.hash.slice(1)).scrollIntoView()
  if (host && host!==featured?.host) notify('这条收录已不可用，试试其他网站。')
}
function filter(preferred, target=1, update=true) {
  if (update) returnPoint = null
  const words = normalize(el('q').value).split(/\s+/).filter(Boolean)
  const lang = el('lang').value, src = el('source').value
  const now = Date.now()
  all = all.filter(s => s.expiry > now)
  el('size').textContent = format(all.length)+' 个网站'
  items = all.filter(s => (!onlySaved || saved.has(s.host)) && (!topic || topic===s.topic) &&
    (!guided || s.note) && (!lang || lang===s.lang) && (!src || src===s.source) && words.every(w => s.terms.includes(w)))
  for (const b of el('topics').children) b.setAttribute('aria-pressed',b.value===topic)
  revealTopic()
  el('favorites').setAttribute('aria-pressed',onlySaved)
  el('guided').setAttribute('aria-pressed',guided)
  const criteria = [el('q').value.trim(), topic, lang, sources[src], guided && '有玩法提示', onlySaved && '我的收藏']
    .filter(Boolean).join(' · ')
  el('criteria').textContent = criteria
  el('criteria').title = criteria
  el('clear').hidden = !criteria
  el('none').hidden = items.length>0
  el('none').textContent = !all.length ? '网站库正在复查，暂时没有可用条目。' :
    onlySaved && !saved.size ? '还没有收藏。点站名旁的书签，就能把网站留在这里。' : '没有匹配的网站。试试减少关键词或清除筛选。'
  seen.clear()
  show(items.includes(preferred) ? preferred : items[(clampPage(target)-1)*size])
  showPage(target,update)
  el('enterFlow').disabled=!items.length
  if (stream.active) stream.enter(featured)
  stream.refreshRecords()
}
function show(s, artwork) {
  featured=s
  if (!stream.active) highlight()
  el('spot').hidden=!s
  el('random').disabled=items.length<2
  if (!s) {
    el('open').removeAttribute('href')
    for (const k of ['title','blurb','origin','meta','art']) el(k).replaceChildren()
    return
  }
  seen.add(s)
  el('art').innerHTML=artwork || localArt(s,true)
  el('meta').textContent=s.topic+'  ·  '+s.lang
  el('title').textContent=s.title
  el('blurb').textContent=s.note || s.tags.join('  ·  ')
  el('blurb').hidden=!(s.note || s.tags.length)
  const source = sources[s.source]+(s.source==='R' ? ' · '+new URL(s.ref).hostname : s.source==='A' ? ' · '+s.ref.split('/').pop() : '')
  el('origin').textContent=s.host+'  /  '+source+'  /  '+s.date.replaceAll('-','.')+' 自动检查'
  el('open').href=s.url
  el('open').onclick=e=>guard(e,s)
  paintBookmark()
}
function paintBookmark() {
  const on=saved.has(featured.host)
  setAction(el('bookmark'),'bookmark',on?'已收藏':'收藏')
  el('bookmark').setAttribute('aria-pressed',on)
}
function guard(e,s) {
  if (!fresh(s)) { e.preventDefault(); filter(); notify('收录已到期，等待复查。') }
  else if (stream.active) stream.opened(s)
}
function save(s) {
  if (!fresh(s)) { filter(); return }
  const persisted=bookmarks.toggle(s.host)
  refreshSaves()
  notify(!persisted?'浏览器未允许保存，本次更改仅在当前页面有效。':
    saved.has(s.host)?'已收藏到本浏览器的网站库':'已取消收藏')
}
function refreshSaves() {
  if (onlySaved) filter(featured,page)
  else {
    if (featured) paintBookmark()
    for (const b of el('grid').querySelectorAll('.star')) mark(b,byHost.get(b.dataset.host))
    if (stream.active) stream.prepare()
  }
}
function mark(b,s) {
  b.setAttribute('aria-pressed',saved.has(s.host))
  b.title=saved.has(s.host)?'取消收藏':'收藏'
  b.setAttribute('aria-label',b.title+' '+s.title)
}
function card(s, index) {
  const box=node('article','entry')
  const number=node('span','ordinal',String((page-1)*size+index+1).padStart(2,'0'))
  number.setAttribute('aria-hidden','true')
  const label=node('span','category')
  label.innerHTML=localArt(s,false)
  label.append(s.topic+' · '+s.lang)
  const star=button('star','',()=>save(s))
  star.append(actionIcon('bookmark'))
  star.dataset.host=s.host
  mark(star,s)
  const link=node('a')
  const name=node('span','',s.title)
  name.dir='auto'
  link.append(name,actionIcon('open'))
  link.href=s.url
  link.target='_blank'
  link.rel='noopener noreferrer external'
  link.onclick=e=>guard(e,s)
  const info=node('p','',s.note || s.tags.join(' · ') || sources[s.source])
  const details=button('detail','详情与分享',()=>{
    if (!fresh(s)) { filter(); return }
    // Keep the list anchor with this history entry, never in the URL being shared.
    returnPoint={host:s.host,top:details.getBoundingClientRect().top}
    try {
      history.replaceState({listPoint:returnPoint},'')
      history.pushState({returnPoint},'')
    } catch { /* Local files may only allow in-page navigation. */ }
    el('backToResults').hidden=false
    show(s)
    updateAddress()
    focusSpot()
  })
  details.dataset.host=s.host
  details.setAttribute('aria-label',s.title+' 详情与分享')
  box.append(number,link,node('span','domain',s.host),info,label,details,star)
  return box
}
function detailAt(point) {
  if (point) return [...el('grid').querySelectorAll('.detail')].find(b=>b.dataset.host===point.host)
}
function highlight() {
  el('grid').querySelector('[aria-current]')?.removeAttribute('aria-current')
  detailAt(featured)?.setAttribute('aria-current','true')
}
function returnToList(point) {
  const target=detailAt(point)
  if (!target) return
  target.focus({preventScroll:true})
  const top=Math.max(el('count').parentElement.offsetHeight+8,Math.min(point.top,innerHeight-target.offsetHeight-8))
  window.scrollBy(0,target.getBoundingClientRect().top-top)
}
function clampPage(n) {
  return Math.max(1,Math.min(Math.ceil(items.length/size),Math.trunc(n)||1))
}
function showPage(n,update=true) {
  const total=Math.ceil(items.length/size)
  page=clampPage(n)
  const first=(page-1)*size
  el('grid').replaceChildren(...items.slice(first,first+size).map(card))
  highlight()
  el('backToResults').hidden=!detailAt(returnPoint)
  el('count').textContent=format(items.length)+' 个结果'
  if (total>1) el('count').append(node('span','range','当前 '+format(first+1)+'–'+format(Math.min(first+size,items.length))))
  el('pages').hidden=total<2
  el('page').value=page
  el('total').textContent=el('page').max=total
  el('prevPage').disabled=page===1
  el('nextPage').disabled=page===total
  if (update) updateAddress()
}
function jump(n) {
  returnPoint=null
  if (items.some(s=>!fresh(s))) filter(undefined,n)
  else {
    show(items[(clampPage(n)-1)*size])
    showPage(n)
  }
  el('count').focus({preventScroll:true})
  el('results').scrollIntoView()
}
function focusFilters() {
  el('q').focus({preventScroll:true})
  el('browse').scrollIntoView()
}
function focusSpot() {
  el('title').focus({preventScroll:true})
  el('spot').scrollIntoView()
}
function init() {
  if (!readCatalogue()) return
  stream=createStream()
  el('expandTopics').onclick=()=>{
    el('topics').classList.toggle('expanded')
    revealTopic()
  }
  window.addEventListener('resize',revealTopic)
  document.addEventListener('keydown',e=>{
    if (e.key!=='/' || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || stream.active ||
      document.querySelector('dialog[open]') || e.target.closest('input,select,textarea,[contenteditable]')) return
    e.preventDefault()
    focusFilters()
  })
  el('backToResults').onclick=()=>returnToList(returnPoint)
  window.addEventListener('popstate',e=>{
    returnPoint=e.state?.returnPoint
    el('backToResults').hidden=!detailAt(returnPoint)
    if (e.state?.listPoint) requestAnimationFrame(()=>returnToList(e.state.listPoint))
  })
  el('random').onclick=()=>{
    if (items.some(s=>!fresh(s))) { filter(); return }
    show(randomUnseen(items,seen,featured))
    updateAddress()
  }
  el('prevPage').onclick=()=>jump(page-1)
  el('nextPage').onclick=()=>jump(page+1)
  el('page').onchange=()=>jump(Number(el('page').value))
  el('page').onkeydown=e=>{ if(e.key==='Enter') el('page').blur() }
  el('bookmark').onclick=()=>save(featured)
  el('favorites').onclick=()=>{ onlySaved=!onlySaved; filter() }
  el('guided').onclick=()=>{ guided=!guided; filter() }
  el('q').oninput=e=>{ if (!e.isComposing) filter() }
  el('q').oncompositionend=()=>filter()
  el('q').onkeydown=e=>{ if(e.key==='Enter' && featured && !e.isComposing) focusSpot() }
  el('lang').onchange=el('source').onchange=()=>filter()
  el('editFilters').onclick=focusFilters
  el('clear').onclick=()=>{
    topic=el('q').value=el('lang').value=el('source').value=''
    onlySaved=guided=false
    filter()
    focusFilters()
  }
  el('share').onclick=async()=>{
    if (!fresh(featured)) { filter(); return }
    const url=base+'#site='+featured.host
    if (navigator.share) {
      try { await navigator.share({url,title:featured.title+' · Webshow'}); return }
      catch(error) { if(error.name==='AbortError') return }
    }
    try { await navigator.clipboard.writeText(url); notify('已复制这条收录的链接') }
    catch { el('link').value=url; el('copy').showModal(); el('link').select() }
  }
  window.addEventListener('hashchange',restore)
  const refresh=()=>{ if(all.some(s=>!fresh(s))) filter(featured,page) }
  window.addEventListener('pageshow',refresh)
  document.addEventListener('visibilitychange',refresh)
  restore()
}
init()
