'use strict'
const $ = id => document.getElementById(id)
const key = 'webshow-editorial-saves-v1'
const defaultBase = 'https://sherlock-miller.github.io/webshow/'
function shareBase() {
  const custom = window.webshowShareBase
  if (typeof custom === 'string') {
    try {
      const url = new URL(custom)
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin === location.origin && !url.search && !url.hash) {
        return url.href
      }
    } catch {}
  }
  return defaultBase
}
const serial = n => String(n).padStart(2, '0')
const saved = new Set()
try {
  const data = JSON.parse(localStorage.getItem(key))
  if (Array.isArray(data)) picks.filter(p => data.includes(p.id)).forEach(p => saved.add(p.id))
} catch { /* Storage can be unavailable. Session saves still work. */ }

let timer, networkDay
function notify(text) {
  $('toast').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => { $('toast').textContent = '' }, 2700)
}

let items = [], current, group = '全部', seen = new Set()
const issueList = typeof editorialIssues !== 'undefined' && Array.isArray(editorialIssues) ? editorialIssues : []
const issueMap = new Map(issueList.map(item => [item.id, item]))
const defaultIssueId = issueList[0]?.id || 'vol-01'
const pickIssue = p => (p.issue && issueMap.has(p.issue) ? p.issue : defaultIssueId)
for (const issue of issueList) {
  const option = document.createElement('option')
  option.value = issue.id
  option.textContent = issue.code + ' · ' + issue.title
  $('issue').append(option)
}
const groups = ['全部', ...new Set(picks.map(p => p.category)), '收藏']
const requested = () => picks.find(p => '#work-' + p.id === location.hash.split('&')[0])
const recent = p => Date.now() < Date.parse(p.checked + 'T00:00:00+08:00') + 90 * 86400000
const matches = p => recent(p) && (!$('issue').value || pickIssue(p) === $('issue').value) && (group === '全部' || group === p.category || group === '收藏' && saved.has(p.id))
const fallbackArt = (el, pick, prefix) => {
  // Only internal geometric primitives from prints.js go into the SVG.
  el.innerHTML = printFor(pick.id, prefix)
}
const artwork = (element, pick, prefix, eager = false) => {
  if (typeof siteCover !== 'undefined' && siteCover.render(element, pick, el => fallbackArt(el, pick, prefix), { eager })) {
    return
  }
  fallbackArt(element, pick, prefix)
}
const tiles = new Map()
for (const item of picks) {
  item.languages = siteLanguage.read(item.language)
  const tile = document.createElement('button')
  const picture = document.createElement('span')
  const title = document.createElement('strong')
  const caption = document.createElement('span')
  artwork(picture, item, 'tile-' + item.id, false)
  title.textContent = item.title
  caption.title = item.language
  tile.append(picture, title, caption)
  tile.onclick = () => show(item, { focus: true })
  tiles.set(item, tile)
}
$('issue').onchange = () => filter(group)
$('net').onchange = () => {
  siteNetwork.remember($('net').value)
  filter(group)
}
$('lang').onchange = () => filter(group)
for (const label of groups) {
  const button = document.createElement('button')
  button.textContent = label
  button.onclick = () => {
    filter(label)
    if (items.length) {
      $('heading').focus({preventScroll:true})
      $('feature').scrollIntoView({block:'start'})
    }
  }
  $('filters').append(button)
}

function renderIssueLead(issueId) {
  const meta = issueId ? issueMap.get(issueId) : null
  const leadEl = $('issueLead')
  if (!meta) {
    leadEl.hidden = true
    leadEl.replaceChildren()
    return
  }
  const heading = document.createElement('strong')
  heading.textContent = meta.code + ' · ' + meta.title
  const date = document.createElement('span')
  date.className = 'issue-date'
  date.textContent = meta.published.replaceAll('-', '.')
  const text = document.createElement('span')
  text.className = 'issue-lead-text'
  text.textContent = meta.lead
  leadEl.replaceChildren(heading, date, text)
  leadEl.hidden = false
}

function filter(next, preferred = current, update = true, language = $('lang').value, issue = $('issue').value) {
  networkDay = siteNetwork.day()
  group = next
  const nextIssue = issue && issueMap.has(issue) ? issue : ''
  $('issue').value = nextIssue
  renderIssueLead(nextIssue)
  const pool = picks.filter(matches)
  const net = $('net').value
  const eligible = pool.filter(p=>siteNetwork.matches(p,net))
  siteLanguage.options($('lang'),eligible,language,true)
  const lang = $('lang').value
  siteNetwork.options($('net'),pool.filter(p=>siteLanguage.matches(p.languages,lang)),net)
  $('networkHint').textContent = siteNetwork.hint(net)
  const live = picks.filter(recent)
  const latest = live.map(p => p.checked).sort().at(-1) || ''
  $('dateline').textContent = live.length
    ? '公开选刊 · ' + live.length + ' 件 · 最近核验 ' + latest.replaceAll('-', '.')
    : '公开选刊 · 暂无在架作品'
  items = eligible.filter(p=>siteLanguage.matches(p.languages,lang))
  const params = new URLSearchParams()
  if (lang) params.set('lang',lang)
  if (net) params.set('net',net)
  document.querySelector('.stream-link').href = 'library/index.html#flow=1'+(params.size?'&'+params:'')
  document.querySelector('.browse-link').href = 'library/index.html'+(params.size?'#'+params:'')
  seen.clear()
  for (const b of $('filters').children) b.setAttribute('aria-pressed', b.textContent === group)
  $('cards').replaceChildren(...items.map(p => {
    const tile = tiles.get(p)
    const host = new URL(p.url).hostname.replace(/^www\./, '')
    const domain = document.createElement('bdi')
    domain.textContent = host
    const meta = p.category + ' · ' + siteLanguage.label(p.languages,lang)
    tile.lastElementChild.replaceChildren(siteNetwork.badge(p),meta,domain)
    return tile
  }))
  $('empty').hidden = !!items.length
  $('feature').hidden = $('switches').hidden = !items.length
  for (const b of document.querySelectorAll('.switch button')) b.disabled = items.length < 2
  if (items.length) show(items.includes(preferred) ? preferred : items[0], { update })
  else {
    current = null
    $('visit').removeAttribute('href')
    $('empty').textContent = net && pool.length ? '当前网络和语言条件下没有作品。请调整筛选条件。' :
      lang && pool.length ? '本组没有该语言的作品。请换一种语言或切回「全部语言」。' :
      group === '收藏' ? '这里还没有可用的收藏。点「全部」挑一件，再按「收藏」。' : '本组正在复核，暂时没有可推荐的作品。'
    if (update) address('')
  }
}

function address(hash) {
  if ($('issue').value) hash += (hash?'&':'#')+'issue='+encodeURIComponent($('issue').value)
  if ($('net').value) hash += (hash?'&':'#')+'net='+$('net').value
  if ($('lang').value) hash += (hash?'&':'#')+'lang='+encodeURIComponent($('lang').value)
  const pathname = !hash && ['http:', 'https:'].includes(location.protocol) && location.pathname.endsWith('/')
    ? location.pathname + 'index.html'
    : location.pathname
  try { history.replaceState(null, '', pathname + location.search + hash) } catch { /* local preview */ }
}
function show(p, { focus = false, update = true } = {}) {
  if (!p || !items.includes(p)) return
  if (!recent(p) || !siteNetwork.matches(p,$('net').value)) { filter(group); return }
  current = p
  seen.add(p)
  for (const [item, tile] of tiles) tile.setAttribute('aria-pressed', item === p)
  artwork($('picture'), p, 'cover', true)
  $('number').textContent = serial(items.indexOf(p) + 1) + ' / ' + serial(items.length)
  $('kind').textContent = [p.category, siteLanguage.label(p.languages,$('lang').value), p.device].join('  ·  ')
  $('kind').title = p.language
  $('heading').textContent = p.title
  $('by').textContent = p.name + '  /  ' + p.author
  $('intro').textContent = p.intro
  const tag = document.createElement('b')
  tag.textContent = '试一试'
  $('task').replaceChildren(tag, p.task)
  $('visit').href = p.url
  $('host').replaceChildren(siteNetwork.badge(p),new URL(p.url).hostname)
  $('host').title = siteNetwork.detail(p)
  $('review').textContent = '编辑推荐  ·  ' + p.checked.replaceAll('-', '.') + ' 核验'
  $('save').textContent = saved.has(p.id) ? '已收藏' : '收藏'
  $('save').setAttribute('aria-pressed', saved.has(p.id))
  if (update) address('#work-' + p.id)
  if (focus) {
    $('heading').focus({preventScroll:true})
    $('feature').scrollIntoView({block:'start'})
  }
}
function openShared() {
  const p = requested()
  const params = new URLSearchParams(location.hash.slice(1))
  const lang = params.get('lang') || ''
  const rawIssue = params.get('issue') || ''
  const validIssue = issueMap.has(rawIssue) ? rawIssue : ''
  const issue = p && recent(p) && validIssue && pickIssue(p) !== validIssue ? '' : validIssue
  if (['#join','#index'].includes(location.hash) && networkDay!==undefined) return
  siteNetwork.options($('net'),[],siteNetwork.restore(params,!!p))
  if (p && recent(p)) filter('全部', p, false, lang, issue)
  else filter('全部', null, false, lang, issue)
  if (p && !recent(p)) notify('这件作品已暂停推荐，等待复核。')
  else if (!p && location.hash.startsWith('#work-')) notify('找不到这条推荐，请看看其他作品。')
  if (p) $('feature').scrollIntoView({block:'start'})
  else if (location.hash === '#join' || location.hash === '#index') $(location.hash.slice(1)).scrollIntoView()
}
window.addEventListener('hashchange', openShared)
const brandLink = document.querySelector('.brand')
if (brandLink) {
  brandLink.addEventListener('click', e => {
    if (
      ['http:', 'https:'].includes(location.protocol) &&
      !document.querySelector('script[src="/directory.js"]') &&
      location.pathname.endsWith('/')
    ) {
      e.preventDefault()
      location.assign(new URL('library/index.html#flow=1', location.href))
    }
  })
}
function refreshSelection() {
  if (networkDay!==siteNetwork.day() || items.some(p => !recent(p))) filter(group)
}
window.addEventListener('pageshow',refreshSelection)
document.addEventListener('visibilitychange',refreshSelection)
$('visit').onclick = e => {
  if (!current || !recent(current) || !siteNetwork.matches(current,$('net').value)) { e.preventDefault(); filter(group); notify('这件作品需要复核。') }
}
function step(offset) {
  if (items.length > 1) show(items[(items.indexOf(current) + offset + items.length) % items.length])
}
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('shuffle').onclick = () => {
  if (seen.size === items.length) seen = new Set([current])
  const pool = items.filter(p => !seen.has(p))
  show(pool[Math.floor(Math.random()*pool.length)])
}
$('save').onclick = () => {
  if (!current) return
  const id = current.id
  if (saved.has(id)) saved.delete(id)
  else saved.add(id)
  if (group === '收藏') {
    filter(group)
    if (!current) $('filters').lastElementChild.focus()
  } else show(current)
  try {
    localStorage.setItem(key, JSON.stringify([...saved]))
    notify(saved.has(id) ? '已收藏在当前浏览器' : '已取消收藏')
  } catch { notify('浏览器未允许保存，本次更改只在当前页面有效。') }
}
$('share').onclick = async () => {
  const url = shareBase() + '#work-' + current.id
  if (navigator.share) {
    try { await navigator.share({ title: current.title + ' · Webshow', url }); return }
    catch (error) { if (error.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); notify('已复制这张卡片的链接') }
  catch { $('link').value = url; $('copy').showModal(); $('link').select() }
}
document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey || $('copy').open || !current) return
  if (!['ArrowRight','ArrowLeft'].includes(event.key)) return
  if ($('feature').getBoundingClientRect().bottom < 0 || event.target.closest('#cards, #filters, select')) return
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
