'use strict'
const $ = id => document.getElementById(id)
const key = 'webshow-editorial-saves-v1'
const base = 'https://sherlock-miller.github.io/webshow/'
const serial = n => String(n).padStart(2, '0')
const bookmarks = localBookmarks(key,id=>picks.some(p=>p.id===id),refreshSaves)
const saved = bookmarks.values

let timer
function notify(text) {
  $('toast').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => { $('toast').textContent = '' }, 2700)
}

let items = [], current, group = '全部', returnPoint
const seen = new Set()
const groups = ['全部', ...new Set(picks.map(p => p.category)), '收藏']
const search = $('pickSearch')
function showTips(enabled) {
  $('showTips').setAttribute('aria-pressed', enabled)
  $('cards').classList.toggle('with-tips',enabled)
}
$('showTips').onclick = () => {
  showTips(!$('cards').classList.contains('with-tips'))
  // Retain the selected work when switching layouts on the #index history entry.
  try { history.replaceState({...history.state, ...viewState()}, '') } catch { /* local preview */ }
}
$('clearSearch').onclick = () => {
  search.value = ''
  refine('全部')
  search.focus({ preventScroll: true })
}
const normalize = text => text.normalize('NFKC').trim().toLowerCase()
const searchable = new Map(picks.map(p => [p, normalize([p.title,p.name,p.author,p.url,p.category,
  p.intro,p.task,p.language,p.device].join(' '))]))
const requested = () => picks.find(p => '#work-' + p.id === selectionHash())
const recent = p => Date.now() < Date.parse(p.checked + 'T00:00:00+08:00') + 90 * 86400000
const matches = p => recent(p) && (group === '全部' || group === p.category || group === '收藏' && saved.has(p.id))
const artwork = (element, pick, prefix) => {
  // Only internal geometric primitives from prints.js go into the SVG.
  element.innerHTML = printFor(pick.id, prefix)
}
const tiles = new Map()
for (const item of picks) {
  const tile = document.createElement('button')
  const picture = document.createElement('span')
  const title = document.createElement('strong')
  const caption = document.createElement('span')
  const guide = document.createElement('span')
  guide.className = 'guide'
  guide.textContent = item.task
  const device = document.createElement('span')
  device.className = 'device'
  device.textContent = item.device
  caption.className = 'caption'
  artwork(picture, item, 'tile-' + item.id)
  picture.append(actionIcon('bookmark'))
  title.textContent = item.title
  caption.textContent = item.category + '  /  ' + new URL(item.url).hostname.replace(/^www\./, '')
  tile.append(picture, title, caption, guide, device)
  tile.onclick = () => selectFromIndex(item, tile)
  tiles.set(item, tile)
}
for (const label of groups) {
  const button = document.createElement('button')
  if (label==='收藏') setAction(button,'bookmark',label)
  else button.textContent = label
  button.dataset.group = label
  button.onclick = () => refine(label)
  $('filters').append(button)
}

function refine(label) {
  const top = $('index').getBoundingClientRect().top
  returnPoint = null
  filter(label)
  // Filtering should keep the search field and tabs under the user's fingers.
  if (top < innerHeight) window.scrollBy(0,$('index').getBoundingClientRect().top-top)
}
function selectFromIndex(item, control) {
  returnPoint = {id:control===search ? null : item.id, top:control.getBoundingClientRect().top}
  // Give the list its own history entry, even when Enter opens the work
  // already on display. Keep the search and scroll position out of shared links.
  try {
    history.replaceState({...viewState(), indexPoint:returnPoint,
      selectionHash:'#work-'+current.id}, '', '#index')
    history.pushState(null,'')
  } catch { /* The on-page return button also works without browser history. */ }
  show(item, {focus:true})
}
function returnToIndex(point) {
  const tile = tiles.get(items.find(item=>item.id===point.id))
  const target = tile || search
  target.focus({preventScroll:true})
  const top = Math.max(8, Math.min(point.top,innerHeight-target.offsetHeight-8))
  window.scrollBy(0,target.getBoundingClientRect().top-top)
}
$('backToIndex').onclick = () => returnToIndex(returnPoint)
search.oninput = event => { if (!event.isComposing) refine(group) }
search.oncompositionend = () => refine(group)
search.onkeydown = event => {
  if (event.isComposing) return
  if (event.key==='Enter' && items.length) selectFromIndex(items[0],search)
  if (event.key==='Escape' && search.value) {
    event.preventDefault()
    search.value=''
    refine(group)
  }
}
function filter(next, preferred = current, update = true) {
  group = next
  const words = normalize(search.value).split(/\s+/).filter(Boolean)
  items = picks.filter(p=>matches(p) && words.every(word=>searchable.get(p).includes(word)))
  seen.clear()
  for (const b of $('filters').children) b.setAttribute('aria-pressed', b.dataset.group === group)
  $('pickCount').textContent = items.length+' 件'
  $('cards').replaceChildren(...items.map(p => tiles.get(p)))
  $('empty').hidden = !!items.length
  $('feature').hidden = !items.length
  for (const id of ['prev','next','shuffle']) $(id).disabled = items.length < 2
  if (items.length) show(items.includes(preferred) ? preferred : items[0], { update })
  else {
    current = null
    $('visit').removeAttribute('href')
    $('emptyMessage').textContent = words.length ? '没有符合条件的作品。试试换个词。' :
      group === '收藏' ? '还没有收藏。打开一件喜欢的作品，点「收藏」就能在这里找到它。' : '本组正在复核，暂时没有可推荐的作品。'
    $('clearSearch').hidden = !picks.some(recent)
    if (update) address('')
  }
}

function viewState() {
  return {group, query:search.value, tips:$('cards').classList.contains('with-tips')}
}
function address(hash) {
  try { history.replaceState({...viewState(), returnPoint}, '', location.pathname + location.search + hash) } catch { /* local preview */ }
}
function show(p, { focus = false, update = true } = {}) {
  if (!p || !items.includes(p)) return
  if (!recent(p)) { filter(group); return }
  current = p
  seen.add(p)
  $('backToIndex').hidden = !returnPoint
  for (const [item, tile] of tiles) tile.setAttribute('aria-pressed', item === p)
  artwork($('picture'), p, 'cover')
  $('number').textContent = serial(items.indexOf(p) + 1) + ' / ' + serial(items.length)
  const category = document.createElement('b')
  category.textContent = p.category
  $('kind').replaceChildren(category, p.language + '  ·  ' + p.device)
  $('heading').textContent = p.title
  $('by').textContent = p.name + '  /  ' + p.author
  $('intro').textContent = p.intro
  $('task').textContent = p.task
  $('visit').href = p.url
  $('host').textContent = new URL(p.url).hostname
  $('review').textContent = p.checked.replaceAll('-', '.') + ' 核验'
  paintSaves()
  if (update) address('#work-' + p.id)
  if (focus) {
    $('heading').focus({preventScroll:true})
    $('feature').scrollIntoView({block:'start'})
  }
}
function paintSaves() {
  for (const [item,tile] of tiles) tile.classList.toggle('saved',saved.has(item.id))
  const on=saved.has(current?.id)
  setAction($('save'),'bookmark',on?'已收藏':'收藏')
  $('save').setAttribute('aria-pressed',on)
}
function refreshSaves() {
  if (group==='收藏') filter(group)
  else paintSaves()
}
function openShared() {
  const p = requested()
  const state = history.state
  showTips(!!state?.tips)
  if (groups.includes(state?.group)) {
    search.value = state.query || ''
    returnPoint = state.returnPoint
    filter(state.group,p,false)
  } else if (p && recent(p)) {
    search.value=''
    returnPoint=null
    filter('全部', p, false)
  }
  else if (!current) filter('全部', null, false)
  if (p && !recent(p)) notify('这件作品已暂停推荐，等待复核。')
  else if (!p && location.hash.startsWith('#work-')) notify('找不到这条推荐，请看看其他作品。')
  if (location.hash === '#index' && state?.indexPoint) {
    requestAnimationFrame(()=>returnToIndex(state.indexPoint))
  } else if (location.hash === '#join' || location.hash === '#index') $(location.hash.slice(1)).scrollIntoView()
  else if (p) $('feature').scrollIntoView({block:'start'})
}
window.addEventListener('hashchange', openShared)
window.addEventListener('pageshow', () => {
  if (items.some(p => !recent(p))) filter(group)
})
$('visit').onclick = e => {
  if (!current || !recent(current)) { e.preventDefault(); filter(group); notify('这件作品需要复核。') }
}
function step(offset) {
  if (items.length > 1) show(items[(items.indexOf(current) + offset + items.length) % items.length])
}
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('shuffle').onclick = () => show(randomUnseen(items,seen,current))
$('save').onclick = () => {
  if (!current) return
  const id = current.id
  const persisted=bookmarks.toggle(id)
  refreshSaves()
  if (!current) $('filters').lastElementChild.focus()
  notify(!persisted?'浏览器未允许保存，本次更改只在当前页面有效。':
    saved.has(id)?'已收藏在当前浏览器':'已取消收藏')
}
$('share').onclick = async () => {
  const url = base + '#work-' + current.id
  if (navigator.share) {
    try { await navigator.share({ title: current.title + ' · Webshow', url }); return }
    catch (error) { if (error.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); notify('已复制这张卡片的链接') }
  catch { $('link').value = url; $('copy').showModal(); $('link').select() }
}
document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing ||
      document.querySelector('dialog[open]') || event.target.closest('input,textarea,select,[contenteditable]')) return
  if (event.key==='/') {
    event.preventDefault()
    search.focus({preventScroll:true})
    $('index').scrollIntoView()
    return
  }
  if (!current || !['ArrowRight','ArrowLeft'].includes(event.key)) return
  if (event.shiftKey || window.getSelection()?.isCollapsed === false || event.target.closest('#cards')) return
  if (event.target.closest('#filters')) $('feature').scrollIntoView()
  else if ($('feature').getBoundingClientRect().bottom < 0) return
  event.preventDefault()
  step(event.key === 'ArrowRight' ? 1 : -1)
})
let start
$('picture').addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : null }, {passive:true})
$('picture').addEventListener('touchend', e => {
  if (!start) return
  const dx=e.changedTouches[0].clientX-start.clientX, dy=e.changedTouches[0].clientY-start.clientY
  if (Math.abs(dx)>42 && Math.abs(dx)>1.6*Math.abs(dy)) step(dx<0?1:-1)
  start=null
}, {passive:true})
openShared()
