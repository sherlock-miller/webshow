'use strict'
// The dataset contains plain text, never markup. The only SVG shapes used here are local paths.
const el = id => document.getElementById(id)
const sources = {
  W: 'W3Cay', R: 'Wander', C: '中文独立博客', H: 'Show HN',
  D: '中国独立开发者', T: '开往',
  A: 'Awesome 合集', L: '1MB Club', K: 'Kagi Small Web', U: '大学圈'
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
const defaultBase = 'https://sherlock-miller.github.io/webshow/library/'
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
// Directory counts are nonnegative integers. Avoid cold Intl initialization on the first card.
const format = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',')
const normalize = s => s.normalize('NFKC').toLowerCase().trim()
const expiryFor = date => {
  // Published dates are always YYYY-MM-DD, which is cheaper to read than Date.parse.
  const parts = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date)
  // Date.UTC maps years 0–99 to 1900–1999. Keep those on the ISO parser.
  if (parts && +parts[1] >= 100 && +parts[2] >= 1 && +parts[2] <= 12 && +parts[3] >= 1 && +parts[3] <= 31)
    return Date.UTC(+parts[1], +parts[2] - 1, +parts[3]) - 8 * 3600000 + 90 * 86400000
  return Date.parse(date + 'T00:00:00+08:00') + 90 * 86400000
}
const fresh = site => site.expiry > Date.now()
// Search terms are only needed once a reader types, so they are built on demand
// and warmed up while the page is idle.
function searchTerms(url,title,topic,languages,source,tags,note) {
  return normalize([url,title,topic,...languages,languages.length>1 ? '多语言' : '',
    sources[source],...tags,note].join(' '))
}
function termsOf(site) {
  return site.terms ??= searchTerms(site.url,site.title,site.topic,site.languages,site.source,site.tags,site.note)
}
const seedSize = 600, batchSize = 2500
const loaded = new Map()
let catalogue = [], pendingRows, summary
// Saved links, personal circles and the flow trail can point beyond the seeds.
// Index raw hosts only on a miss. Materialize just the requested rows.
const byHost = {
  get(host) {
    if (!host || loaded.has(host) || !pendingRows) return loaded.get(host)
    return pendingRows.lookup(host)
  },
  has(host) { return !!this.get(host) },
  get size() { return loaded.size },
}
// Full-directory consumers (including the circle editor) need a synchronous snapshot.
Object.defineProperty(window,'all',{get() {
  flushCatalogue()
  return catalogue
}})
let saved = new Set()
let items = [], languagePool = [], networkPool = [], featured, topic = '', onlySaved = false, page = 1, seen = new Set()
let timer, stream, circles, networkDay, listPending = false
const eligible = site => fresh(site) && siteNetwork.matches(site,el('net').value)
function notify(text) {
  el('toast').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => { el('toast').textContent = '' }, 2800)
}

const escapeBookmarkHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char])
function bookmarkHtml(sites) {
  const stamp = Math.floor(Date.now() / 1000)
  const links = sites.map(site => `    <DT><A HREF="${escapeBookmarkHtml(site.url)}" ADD_DATE="${stamp}">${escapeBookmarkHtml(site.title)}</A>`)
  return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Webshow 收藏</TITLE>\n<H1>Webshow 收藏</H1>\n<DL><p>\n' + links.join('\n') + '\n</DL><p>\n'
}
function exportBookmarks(sites) {
  const url = URL.createObjectURL(new Blob([bookmarkHtml(sites)], { type: 'text/html;charset=utf-8' }))
  const a = Object.assign(node('a'), { href: url, download: 'webshow-bookmarks.html' })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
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
  const glyph = '<path fill="none" stroke="#181c20" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="'+icon+'"/>'
  if (!full) return '<svg aria-hidden="true" viewBox="-5 -5 34 34"><rect x="-5" y="-5" width="34" height="34" fill="'+color+'"/>'+glyph+'</svg>'
  // The hostname only contributes a numeric seed, never markup.
  let seed = 7
  for (const c of site.host) seed = (seed * 31 + c.charCodeAt(0)) >>> 0
  const petals = 6 + seed % 8, angle = seed % 45, step = 360 / petals
  const repeat = (n,paint) => Array.from({length:n},(_,i)=>paint(i)).join('')
  const ink = '#172122'
  const spin = (a,body) => '<g transform="rotate('+a+')">'+body+'</g>'
  const patterns = [
    () => repeat(petals,k=>spin(angle+k*step,repeat(6,j=>
      '<ellipse cx="'+(143-j*6)+'" cy="0" rx="'+(135-j*7)+'" ry="'+(45+seed%40-j*5)+'"/>'))),
    () => spin(angle,repeat(36,i=>
      '<path transform="translate(0 '+(i*16-280)+')" stroke-width="'+(2+i%5)+'" d="M-400 0q100 -110 200 0t200 0t200 0t200 0"/>')),
    () => repeat(3*petals,i=>spin(angle+i*step/3,
      '<path fill="'+ink+'" d="M0 0Q170 -60 320 130Q180 -22 0 0Z"/>')),
    () => spin(angle,repeat(120,i=>
      '<circle cx="'+(i%12*50-275)+'" cy="'+(Math.floor(i/12)*50-225)+'" r="'+(5+(i*13+seed)%20)+'" stroke-width="4"/>')),
    () => repeat(29,i=>spin(i*4+angle,
      '<rect x="'+(-55-i*7)+'" y="'+(-55-i*7)+'" width="'+(110+i*14)+'" height="'+(110+i*14)+'" rx="18" stroke-width="3"/>')),
    () => repeat(13,i=>'<circle r="'+(80+i*17)+'" stroke-width="'+(2+i)+'" stroke-dasharray="'+(12+angle)+' '+(6+i)+'"/>')
  ]
  const pattern = patterns[seed % patterns.length]()
  return '<svg viewBox="-240 -155 480 310" preserveAspectRatio="xMidYMid slice">'+
    '<rect x="-400" y="-300" width="800" height="600" fill="'+color+'"/>'+
    '<g stroke="#172122" fill="none" stroke-width="1.5">'+pattern+'</g>'+
    '<circle r="66" fill="'+color+'" stroke="#172122" stroke-width="4"/>'+
    '<g transform="scale(3.25) translate(-12 -12)">'+glyph+'</g></svg>'
}

function readCatalogue() {
  if (typeof webshowSites === 'undefined') {
    el('size').textContent = '网站库加载失败，请刷新重试。'
    el('browse').hidden = true
    return false
  }
  // Every published entry is a plain https URL without credentials, port, query
  // or fragment, so the common shape is matched directly and anything else falls
  // back to the full parser.
  const plain = /^https:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,24})(\/[^?#]*)?$/
  function hostOf(url) {
    const quick = plain.exec(url)
    if (quick) return quick[1].replace(/^www\./,'')
    let dest
    try { dest = new URL(url) } catch { return }
    if (dest.protocol !== 'https:' || dest.username || dest.password || dest.port || dest.search || dest.hash) return
    return dest.hostname.replace(/^www\./,'')
  }
  const dates = new Map(), labels = new Map()
  function expiry(date) {
    if (!dates.has(date)) dates.set(date,expiryFor(date))
    return dates.get(date)
  }
  function label(lang) {
    if (!labels.has(lang)) labels.set(lang,{languages:siteLanguage.read(lang)})
    return labels.get(lang)
  }
  function add([url,title,category,lang,source,ref,date,tags,note], campus) {
    if (!Object.hasOwn(themes,category) || !Object.hasOwn(sources,source)) return
    const host = hostOf(url)
    if (!host) return
    if (loaded.has(host)) return loaded.get(host)
    const {languages} = label(lang)
    const site = {url,title,topic:category,lang:languages[0],languages,source,ref,date,tags,note,host,campus,
      expiry: expiry(date)}
    if (!fresh(site)) return
    loaded.set(host,site)
    return site
  }
  // Preserve export order even when a shared link resolves a late row first.
  const rows = [], schools = []
  let cursor = 0, index
  function take(n, batch) {
    const end = Math.min(cursor+n, webshowSites.length)
    while (cursor<end) {
      if (!rows[cursor]) {
        const site = rows[cursor] = add(webshowSites[cursor])
        if (site && batch) batch.push(site)
      }
      cursor++
    }
    return cursor===webshowSites.length
  }
  const complete = take(seedSize)
  for (const c of campuses) {
    for (const s of c.sites) {
      const site = add([s.url,s.title,s.topic,s.lang,'U',s.evidence || s.url,s.checked,
        [c.id,c.name,c.aliases,c.city,s.keywords || ''],s.note],c)
      if (site) schools.push(site)
    }
  }
  catalogue = [...loaded.values()]
  if (!complete) {
    // Count published language labels without parsing URLs or creating site objects.
    const now = Date.now()
    const groups = new Map(), counts = new Map()
    const tally = (languages,n) => {
      for (const name of languages) counts.set(name,(counts.get(name)||0)+n)
      if (languages.length>1) counts.set('多语言',(counts.get('多语言')||0)+n)
    }
    for (const site of catalogue) tally(site.languages,1)
    let total = catalogue.length
    for (let i=cursor;i<webshowSites.length;i++) {
      const row = webshowSites[i]
      if (expiry(row[6])>now) {
        groups.set(row[3],(groups.get(row[3])||0)+1)
        total++
      }
    }
    for (const [lang,n] of groups) tally(label(lang).languages,n)
    summary = {total, counts}
    pendingRows = {
      // A search link must see the entire dataset, but only matching rows need site objects.
      search(words) {
        const matches = []
        for (let i=0;i<webshowSites.length;i++) {
          const [url,title,topic,lang,source,,date,tags,note] = webshowSites[i]
          if (expiry(date)<=now) continue
          const text = searchTerms(url,title,topic,label(lang).languages,source,tags,note)
          if (!words.every(w=>text.includes(w))) continue
          const site = rows[i] ??= add(webshowSites[i])
          if (site) matches.push(site)
        }
        return matches.concat(schools.filter(site=>words.every(w=>termsOf(site).includes(w))))
      },
      lookup(host) {
        if (!index) {
          index = new Map()
          for (let i=cursor;i<webshowSites.length;i++) index.set(hostOf(webshowSites[i][0]),i)
        }
        const i = index.get(host)
        if (i===undefined) return
        const site = rows[i] = add(webshowSites[i])
        if (site) catalogue.push(site)
        return site
      },
      take,
      ordered:()=>rows.concat(schools).filter(site=>site && fresh(site))
    }
  }
  try {
    const list = JSON.parse(localStorage.getItem(storageKey))
    if (Array.isArray(list)) saved = new Set(list.filter(h => byHost.has(h)))
  } catch { /* Always support in-memory bookmarks. */ }
  for (const [code,name] of Object.entries(sources)) el('source').add(new Option(name,code))
  for (const label of ['',...Object.keys(themes)]) {
    const b = button('',label || '全部',() => { topic = label; filter() })
    b.value = label
    el('topics').append(b)
  }
  return true
}
function advanceCatalogue(n) {
  const batch = []
  const finished = pendingRows.take(n,batch)
  const browsing = items===catalogue
  if (finished) {
    catalogue = pendingRows.ordered()
    pendingRows = summary = null
    if (browsing) {
      items = languagePool = networkPool = catalogue
      siteNetwork.options(el('net'),networkPool,el('net').value)
    }
    warmTerms()
  } else {
    // The unfiltered list and flow share the same growing array until final ordering.
    for (const site of batch) catalogue.push(site)
  }
  if (browsing && stream.active) stream.extend(batch)
}
function flushCatalogue() {
  if (pendingRows) advanceCatalogue(webshowSites.length)
}
function scheduleCatalogue() {
  function step() {
    if (!pendingRows) return
    advanceCatalogue(batchSize)
    if (pendingRows) scheduleCatalogue()
  }
  if (window.requestIdleCallback) requestIdleCallback(step,{timeout:500})
  else setTimeout(step,0)
}
function scopeParams() {
  const params = circles.params()
  for (const [k,v] of Object.entries({q:el('q').value,lang:el('lang').value,net:el('net').value,source:el('source').value,
      topic,fav:onlySaved?'1':''})) {
    if (v) params.set(k,v)
  }
  return params
}
function updateAddress() {
  const params = scopeParams()
  if (page>1) params.set('page',page)
  if (featured) params.set('site',featured.host)
  if (stream?.active) params.set('flow','1')
  try { history.replaceState(history.state,'',location.pathname+location.search+(params.size?'#'+params:'')) } catch { /* file preview */ }
}
function restore(event) {
  if (['#about','#browse'].includes(location.hash) && (items.length || circles.inHub)) return
  const params = new URLSearchParams(location.hash.slice(1))
  stream.leave(false)
  if (event) flushCatalogue()
  circles.restore(params)
  if (circles.inHub) {
    items=[]
    show(null)
    return
  }
  el('q').value = (params.get('q') || '').slice(0,120)
  el('source').value = params.get('source') || ''
  if (circles.current?.id) el('source').value=''
  topic = Object.hasOwn(themes,params.get('topic')) ? params.get('topic') : ''
  onlySaved = params.get('fav')==='1'
  const host = params.get('site')
  siteNetwork.options(el('net'),[],siteNetwork.restore(params,!!host),false)
  // A plain flow link needs no hidden grid, filters or throwaway first card.
  // Filtered links and remembered network restrictions still use the full path.
  if (!event && params.size===1 && params.get('flow')==='1' && !el('net').value &&
      pendingRows && catalogue.length>=size) {
    networkDay = siteNetwork.day()
    items = languagePool = networkPool = catalogue
    stream.enter(null,true)
    if (stream.active) {
      listPending = true
      return
    }
    filter(null,1,false)
    return
  }
  filter(byHost.get(host), Number(params.get('page')) || 1, false, params.get('lang') || '')
  const requested=host && byHost.get(host)
  const invalidSite=!!host && (!requested || !fresh(requested) || !items.includes(requested))
  if (params.get('flow')==='1' && !invalidSite) stream.enter(host ? featured : null,!event)
  if (invalidSite) notify('这条收录已不可用或不在当前范围。已保留筛选，可调整条件或返回列表。')
}
function filter(preferred, target=1, update=true, language=el('lang').value) {
  listPending = false
  const words = normalize(el('q').value).split(/\s+/).filter(Boolean)
  const src = el('source').value
  const net = el('net').value
  if (update || (!circles.current && (src || net || language || topic || onlySaved || target!==1 || catalogue.length<size)))
    flushCatalogue()
  const now = Date.now()
  catalogue = catalogue.filter(s => s.expiry > now)
  const pool = circles.current ? circles.pool() : catalogue
  circles.showResources()
  const partial = !circles.current && summary && !words.length
  el('size').textContent = format(!circles.current && summary ? summary.total : pool.length)+' 个网站 · 原站直达'
  networkDay = siteNetwork.day()
  let candidates = pool
  if (pendingRows && !circles.current && words.length) candidates = pendingRows.search(words)
  else if (!partial) candidates = pool.filter(s => (!onlySaved || saved.has(s.host)) && (!topic || topic===s.topic) &&
    (!src || src===s.source) && words.every(w => termsOf(s).includes(w)))
  languagePool = net ? candidates.filter(s=>siteNetwork.matches(s,net,now)) : candidates
  if (partial) {
    const choices = [new Option('全部语言','')]
    for (const name of siteLanguage.filters) {
      const n = summary.counts.get(name)
      if (n) choices.push(new Option(name+' · '+format(n),name))
    }
    el('lang').replaceChildren(...choices)
  } else siteLanguage.options(el('lang'),languagePool,language,true)
  const lang = el('lang').value
  items = lang ? languagePool.filter(s=>siteLanguage.matches(s.languages,lang)) : languagePool
  networkPool = lang ? candidates.filter(s=>siteLanguage.matches(s.languages,lang)) : candidates
  siteNetwork.options(el('net'),networkPool,net,!partial)
  el('networkHint').textContent = siteNetwork.hint(net)
  const topics=circles.current && new Set(pool.map(s=>s.topic))
  for (const b of el('topics').children) {
    b.hidden=!!topics && !!b.value && b.value!==topic && !topics.has(b.value)
    b.setAttribute('aria-pressed',b.value===topic)
  }
  el('favorites').setAttribute('aria-pressed',onlySaved)
  let exportButton = el('exportBookmarks')
  if (!exportButton) {
    exportButton = button('export-bookmarks', '导出书签', () => {
      const sites = [...saved].map(host => byHost.get(host)).filter(site => site && fresh(site) && validBookmarkUrl(site.url))
      if (sites.length) exportBookmarks(sites)
    })
    exportButton.id = 'exportBookmarks'
    el('favorites').after(exportButton)
  }
  const bookmarkSites = [...saved].map(host => byHost.get(host)).filter(site => site && fresh(site) && validBookmarkUrl(site.url))
  exportButton.hidden = !onlySaved || !bookmarkSites.length
  el('clear').hidden = !(words.length || net || lang || src || topic || onlySaved)
  el('none').hidden = items.length>0
  el('none').textContent = !pool.length ? (circles.current ? '圈内站点待复查，暂无可用条目。' : '网站库正在复查，暂时没有可用条目。') :
    onlySaved && !saved.size ? '还没有收藏。点卡片右上角的书签，留到下次再读。' :
      '当前范围没有匹配的网站。调整筛选，或返回列表查看此范围。'
  seen.clear()
  show(items.includes(preferred) ? preferred : items[0])
  showPage(target,update)
  el('enterFlow').disabled=!items.length
  if (stream.active) stream.enter(items.includes(preferred) ? preferred : null)
}
function validBookmarkUrl(value) {
  try {
    const url = new URL(value)
    return /^https:\/\//i.test(value) && url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}
function hasLogoCover(site) {
  if (!site || typeof siteCover === 'undefined' || !siteCover.resolve(site)) return false
  if (site.cover && site.cover.kind === 'logo') return true
  if (typeof coversLibrary === 'undefined' || !coversLibrary || !coversLibrary.items) return false
  const raw = coversLibrary.items[site.url]
  if (!raw || typeof raw !== 'object') return false
  return Array.isArray(raw) ? raw[0] === 'logo' : raw.kind === 'logo'
}
function show(s, artwork) {
  featured=s
  el('spot').hidden=!s
  el('random').disabled=items.length<2
  if (!s) {
    el('open').removeAttribute('href')
    for (const k of ['title','blurb','origin','meta','art','translations','access']) el(k).replaceChildren()
    return
  }
  seen.add(s.host)
  const artHost=el('art')
  const fallback=target=>{ target.innerHTML=artwork || localArt(s,true) }
  if (typeof siteCover!=='undefined' && siteCover) siteCover.render(artHost,s,fallback,{eager:true})
  else fallback(artHost)
  el('meta').textContent=s.topic+'  ·  '+siteLanguage.label(s.languages,el('lang').value)
  el('meta').title=s.languages.join('、')
  el('title').textContent=s.title
  el('translations').hidden=s.languages.length<2
  el('translations').textContent=s.languages.length>1 ? '原站另有'+s.languages.slice(1).join('、')+'入口' : ''
  el('blurb').textContent=s.note || s.tags.join('  ·  ')
  el('blurb').hidden=!(s.note || s.tags.length)
  if (s.campus) {
    const link=node('a','campus-link',s.campus.name)
    link.href='#circle='+s.campus.id
    const proof=node('a','campus-link','收录依据 ↗')
    proof.href=s.ref
    proof.target='_blank'
    proof.rel='noopener noreferrer external'
    proof.onclick=e=>guard(e,s)
    el('origin').replaceChildren(s.host+' · ',link,' · '+s.date.replaceAll('-','.')+' 复核 · ',proof)
  } else {
    const source = sources[s.source]+(s.source==='R' ? ' · '+new URL(s.ref).hostname : s.source==='A' ? ' · '+s.ref.split('/').pop() : '')
    el('origin').textContent=s.host+'  /  '+source+'  /  '+s.date.replaceAll('-','.')+' 自动检查'
  }
  el('access').replaceChildren(siteNetwork.badge(s),siteNetwork.detail(s))
  el('open').href=s.url
  el('open').onclick=e=>guard(e,s)
  el('bookmark').textContent=saved.has(s.host)?'已收藏':'收藏'
  el('bookmark').setAttribute('aria-pressed',saved.has(s.host))
}
function guard(e,s) {
  if (!eligible(s)) { e.preventDefault(); filter(); notify('收录或网络检查结果已过期。') }
  else if (stream.active) stream.opened(s)
}
function save(s) {
  if (!fresh(s)) { filter(); return }
  const host=s.host
  if (saved.has(host)) saved.delete(host)
  else saved.add(host)
  if (onlySaved) filter(featured,page)
  else {
    if (s===featured) show(s)
    const b=[...el('grid').querySelectorAll('.star')].find(b=>b.dataset.host===host)
    if (b) mark(b,s)
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify([...saved]))
    notify(saved.has(host)?'已收藏到本浏览器的网站库':'已取消收藏')
  } catch { notify('浏览器未允许保存，本次更改仅在当前页面有效。') }
  if (stream.active) stream.prepare()
}
function mark(b,s) {
  b.setAttribute('aria-pressed',saved.has(s.host))
  b.setAttribute('aria-label',(saved.has(s.host)?'取消收藏 ':'收藏 ')+s.title)
}
function card(s) {
  const box=node('article','entry')
  const head=node('div','head')
  const label=node('span','category')
  const fallbackMini=target=>{ target.innerHTML=localArt(s,false) }
  if (hasLogoCover(s)) {
    const badgeHost=node('span','category-art')
    siteCover.render(badgeHost,s,fallbackMini,{compact:true})
    label.append(badgeHost)
  } else {
    label.innerHTML=localArt(s,false)
  }
  label.append(s.topic+' · '+siteLanguage.label(s.languages,el('lang').value))
  label.title=s.languages.join('、')
  const star=button('star','',()=>save(s))
  star.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1z"/></svg>'
  star.dataset.host=s.host
  mark(star,s)
  head.append(label,star)
  const link=node('a','',s.title+'\u00a0↗')
  link.href=s.url
  link.target='_blank'
  link.rel='noopener noreferrer external'
  link.dir='auto'
  link.onclick=e=>guard(e,s)
  const info=node('p','',s.note || s.tags.join(' · ') || sources[s.source])
  const foot=node('div','foot')
  const details=button('detail','详情与分享',()=>{
    if (!fresh(s)) { filter(); return }
    show(s)
    updateAddress()
    focusSpot()
  })
  details.setAttribute('aria-label',s.title+' 详情与分享')
  foot.append(node('span','',s.host),details)
  info.prepend(siteNetwork.badge(s))
  box.append(head,link,info,foot)
  return box
}
function showPage(n,update=true) {
  const count=summary && items===catalogue ? summary.total : items.length
  const total=Math.ceil(count/size)
  page=Math.max(1,Math.min(total,Math.trunc(n)||1))
  const first=(page-1)*size
  el('grid').replaceChildren(...items.slice(first,first+size).map(card))
  el('count').textContent=format(count)+' 个结果'+(total>1?'  ·  当前 '+format(first+1)+'–'+format(Math.min(first+size,count)):'')
  el('pages').hidden=total<2
  el('page').value=page
  el('total').textContent=el('page').max=total
  el('prevPage').disabled=page===1
  el('nextPage').disabled=page===total
  if (update) updateAddress()
}
function jump(n) {
  flushCatalogue()
  if (networkDay!==siteNetwork.day() || items.some(s=>!fresh(s))) filter(featured,n)
  else showPage(n)
  el('browse').scrollIntoView()
}
function focusSpot() {
  el('title').focus({preventScroll:true})
  el('spot').scrollIntoView()
}
function init() {
  if (!readCatalogue()) return
  circles=createCircles()
  stream=createStream()
  el('random').onclick=()=>{
    flushCatalogue()
    if (networkDay!==siteNetwork.day() || items.some(s=>!fresh(s))) { filter(); return }
    if (seen.size===items.length) seen=new Set([featured.host])
    const pool=items.filter(s=>!seen.has(s.host))
    if (pool.length) show(pool[Math.floor(Math.random()*pool.length)])
    updateAddress()
  }
  el('prevPage').onclick=()=>jump(page-1)
  el('nextPage').onclick=()=>jump(page+1)
  el('page').onchange=()=>jump(Number(el('page').value))
  el('page').onkeydown=e=>{ if(e.key==='Enter') el('page').blur() }
  el('bookmark').onclick=()=>save(featured)
  el('favorites').onclick=()=>{ onlySaved=!onlySaved; filter() }
  el('q').oninput=e=>{ if (!e.isComposing) filter() }
  el('q').oncompositionend=()=>filter()
  el('q').onkeydown=e=>{ if(e.key==='Enter' && featured && !e.isComposing) focusSpot() }
  el('lang').onchange=el('source').onchange=()=>filter()
  el('net').onfocus=flushCatalogue
  el('net').onchange=()=>{
    siteNetwork.remember(el('net').value)
    filter()
  }
  el('clear').onclick=()=>{
    el('net').value=''
    siteNetwork.remember('')
    topic=el('q').value=el('lang').value=el('source').value=''
    onlySaved=false
    filter()
    el('q').focus({preventScroll:true})
  }
  el('share').onclick=()=>{
    if (!fresh(featured)) { filter(); return }
    shareLink('#site='+featured.host,featured.title,'这条收录')
  }
  window.addEventListener('hashchange',restore)
  const refresh=()=>{
    if (circles.inHub) circles.renderHub()
    else if(networkDay!==siteNetwork.day() || catalogue.some(s=>!fresh(s))) filter(featured,page)
  }
  window.addEventListener('pageshow',refresh)
  document.addEventListener('visibilitychange',refresh)
  restore()
  if (pendingRows) scheduleCatalogue()
  else if (webshowSites.length<=seedSize) warmTerms()
}
// Build the search terms in small slices while the page is idle, so the first
// keystroke does not pay for the whole catalogue at once.
function warmTerms() {
  const idle = window.requestIdleCallback ? fn => requestIdleCallback(fn,{timeout:500}) : fn => setTimeout(fn,80)
  let next = 0
  const step = () => {
    const end = Math.min(catalogue.length, next + 1200)
    for (; next < end; next++) if (catalogue[next]) termsOf(catalogue[next])
    if (next < catalogue.length) idle(step)
  }
  idle(step)
}
async function shareLink(hash,title,label) {
  const url=shareBase()+hash
  if (navigator.share) {
    try { await navigator.share({url,title:title+' · Webshow'}); return }
    catch(error) { if(error.name==='AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); notify('已复制'+label+'的链接') }
  catch {
    el('copyLabel').textContent='复制'+label+'的链接'
    el('link').value=url
    el('copy').showModal()
    el('link').select()
  }
}
init()
