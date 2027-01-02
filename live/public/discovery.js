import {
  $,
  el,
  button,
  field,
  form,
  modal,
  close,
  guard,
  toast,
  state,
  hint,
  request,
  icon,
  actionPath,
  group,
  row,
  link,
} from './ui.js'
import { submissionChoices } from './choices.js'
import { discuss, more } from './community.js'
import { login } from './account.js'
import { personButton, followButton } from './circle.js'

function storage(kind, key, value) {
  try {
    if (value === undefined) return JSON.parse(window[kind].getItem('webshow/live/' + key))
    window[kind].setItem('webshow/live/' + key, JSON.stringify(value))
    return true
  } catch {
    return null
  }
}
const local = (key, value) => storage('localStorage', key, value)
const tab = (key, value) => storage('sessionStorage', key, value)
const norm = (s) => s.normalize('NFKC').toLowerCase()
const escapeBookmarkHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char])
function bookmarkHtml(sites) {
  const stamp = Math.floor(Date.now() / 1000)
  const links = sites.map((site) => `    <DT><A HREF="${escapeBookmarkHtml(site.url)}" ADD_DATE="${stamp}">${escapeBookmarkHtml(site.name)}</A>`)
  return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Webshow 收藏</TITLE>\n<H1>Webshow 收藏</H1>\n<DL><p>\n' + links.join('\n') + '\n</DL><p>\n'
}
function downloadBookmarks(sites) {
  const url = URL.createObjectURL(new Blob([bookmarkHtml(sites)], { type: 'text/html;charset=utf-8' }))
  const a = Object.assign(el('a'), { href: url, download: 'webshow-bookmarks.html' })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function validBookmarkUrl(value) {
  try {
    const url = new URL(value)
    return /^https:\/\//i.test(value) && url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}
let editorialMap = null
let editorialLoading = false
let libraryMap = null
let libraryLoading = false
const dismissedLocalUrls = new Set()
function readJsonStorage(rawKey) {
  try {
    const value = JSON.parse(window.localStorage.getItem(rawKey))
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}
function ensureLocalCatalogues() {
  if (!editorialMap && !editorialLoading && readJsonStorage('webshow-editorial-saves-v1').length) {
    editorialLoading = true
    fetch('/showcase/picks.js')
      .then((res) => (res.ok ? res.text() : ''))
      .then((source) => {
        const map = new Map()
        for (const block of source.split(/\n\s*\{/)) {
          const id = /\bid:\s*['"]([^'"]+)['"]/.exec(block)?.[1]
          const url = /\burl:\s*['"]([^'"]+)['"]/.exec(block)?.[1]
          if (id && url && validBookmarkUrl(url)) map.set(id, new URL(url).href)
        }
        editorialMap = map
        if (savedOnly && inDiscovery()) paint()
      })
      .catch(() => { editorialMap = new Map() })
  }
  if (!libraryMap && !libraryLoading && readJsonStorage('webshow-library-saves-v1').length) {
    libraryLoading = true
    Promise.all([
      fetch('/showcase/library/sites.js').then((res) => (res.ok ? res.text() : '')).catch(() => ''),
      fetch('/showcase/library/campuses.js').then((res) => (res.ok ? res.text() : '')).catch(() => ''),
    ])
      .then(([sitesSrc, campusesSrc]) => {
        const map = new Map()
        if (sitesSrc) {
          const sites = JSON.parse(sitesSrc.replace(/^const webshowSites = /, ''))
          for (const [url] of sites) {
            if (validBookmarkUrl(url)) map.set(new URL(url).hostname.replace(/^www\./, ''), new URL(url).href)
          }
        }
        if (campusesSrc) {
          const campuses = JSON.parse(campusesSrc.replace(/^const webshowCampuses = /, ''))
          for (const campus of campuses) {
            for (const site of campus.sites || []) {
              if (validBookmarkUrl(site.url)) map.set(new URL(site.url).hostname.replace(/^www\./, ''), new URL(site.url).href)
            }
          }
        }
        libraryMap = map
        if (savedOnly && inDiscovery()) paint()
      })
      .catch(() => { libraryMap = new Map() })
  }
}
function pendingLocalUrls() {
  if ((editorialLoading && !editorialMap) || (libraryLoading && !libraryMap)) return []
  const cloudUrls = new Set([
    ...state.sites.filter((s) => state.saves.includes(s.id)).map((s) => s.url),
    ...(Array.isArray(state.savedDirectory) ? state.savedDirectory.map((d) => d.url) : []),
  ])
  const urls = []
  const seenUrls = new Set()
  const add = (url) => {
    if (!validBookmarkUrl(url)) return
    url = new URL(url).href
    if (cloudUrls.has(url) || dismissedLocalUrls.has(url) || seenUrls.has(url)) return
    seenUrls.add(url)
    urls.push(url)
  }
  for (const key of ['webshow/live/saved', 'webshow/live/saves']) {
    for (const item of readJsonStorage(key)) {
      if (typeof item !== 'string') continue
      const site = state.sites.find((s) => s.id === item)
      if (!site || site.external) add(site ? site.url : item)
    }
  }
  for (const item of readJsonStorage('webshow-editorial-saves-v1')) {
    if (typeof item !== 'string') continue
    add(validBookmarkUrl(item) ? item : editorialMap?.get(item))
  }
  for (const item of readJsonStorage('webshow-library-saves-v1')) {
    if (typeof item !== 'string') continue
    add(validBookmarkUrl(item) ? item : libraryMap?.get(item))
  }
  // Both the import count and the JSON body size are bounded by the API.
  const batch = []
  let bytes = 11
  for (const url of urls) {
    const size = new TextEncoder().encode(JSON.stringify(url)).length + 1
    if (size > 16384 - 11) continue
    if (batch.length === 200 || bytes + size > 16384) break
    bytes += size
    batch.push(url)
  }
  return batch
}
const categories = ['全部', ...submissionChoices.type]
const collections = [
  {
    title: '科学实验室',
    copy: '尝试一个实验，再读懂背后的原理。',
    match: (s) => ['科研演示', '课程笔记'].includes(s.type),
  },
  {
    title: '设计工作台',
    copy: '从颜色、画幅到图形创作。',
    match: (s) => /图形|画幅|颜色|色值|设计|配色|图像/.test(s.name + s.description),
  },
  {
    title: '夜空漫游',
    copy: '探索星球与亮着灯的城市。',
    match: (s) => /夜空|行星|星系|轨道|深夜/.test(s.name + s.description),
  },
]
const small = matchMedia('(max-width:680px)')
const initial = tab('view') || {}
const viewed = tab('viewed')
const seen = new Set(Array.isArray(viewed) ? viewed.filter((id) => typeof id === 'string') : [])
const shared = new URLSearchParams(location.search).get('work')
let selection = shared || initial.id
let category = shared ? '全部' : initial.filter || '全部'
let language = !shared && siteLanguage.filters.includes(initial.language) ? initial.language : ''
let network = shared ? '' : Object.hasOwn(siteNetwork.labels,initial.network) ? initial.network : siteNetwork.restore(new URLSearchParams())
let preferredLanguage = 'auto'
let showAll = !shared && initial.small === small.matches && initial.showAll === true
let savedOnly = false,
  limit = 12,
  refresh,
  ready = false
function readSaved(fallback = []) {
  const value = local('saved')
  return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : fallback)
}
let saved = readSaved()
let scroll = shared ? 0 : initial.scroll
let preference = false
let previousView
const currentPreference = () => 'preference-' + (state.user?.id ?? 'guest')
const matchesLanguage = site => !language || siteLanguage.matches(siteLanguage.of(site), language)
const supports = (site) => site.device !== (small.matches ? '仅桌面' : '仅手机')
const current = () => state.sites.find((site) => site.id === selection)
const inDiscovery = () => !$('discover-page').hidden

const workCoverUrlPattern = /^\/media\/covers\/works\/[a-z0-9-]{8,48}-r\d+\.webp$/
const workCoverBgPattern = /^#[0-9a-f]{6}$/i

function validWorkCover(site) {
  if (!site?.external || !site.cover || typeof site.cover !== 'object') return null
  if (!['og', 'logo', 'shot'].includes(site.cover.kind)) return null
  if (typeof site.cover.url !== 'string' || !workCoverUrlPattern.test(site.cover.url)) return null
  const bg =
    typeof site.cover.bg === 'string' && workCoverBgPattern.test(site.cover.bg)
      ? site.cover.bg
      : '#f5f2ea'
  return { kind: site.cover.kind, url: site.cover.url, bg }
}

function posterArtwork(site, withCopy = false) {
  const type = site.external ? 'external mode-' + categories.indexOf(site.type) : site.id
  const art = el('span', 'art ' + type, el('i'), el('i'), el('i'), el('i'))
  art.setAttribute('aria-hidden', 'true')
  if (withCopy && site.external) {
    const url = new URL(site.url)
    art.append(
      el(
        'div',
        'poster-copy',
        el('small', '', 'WEBSHOW  /  ' + site.type),
        el('strong', '', url.hostname),
        el('span', '', site.device + '   ·   ' + site.login)
      )
    )
  }
  return art
}

export function artwork(site, { eager = false, withCopy = false } = {}) {
  const cover = validWorkCover(site)
  if (!cover) return posterArtwork(site, withCopy)
  const art = el('span', 'art cover-art cover-' + cover.kind)
  art.setAttribute('aria-hidden', 'true')
  art.style.backgroundColor = cover.bg
  const img = el('img', 'cover-img')
  img.alt = ''
  img.loading = eager ? 'eager' : 'lazy'
  img.decoding = 'async'
  img.addEventListener(
    'error',
    () => {
      art.replaceWith(posterArtwork(site, withCopy))
    },
    { once: true }
  )
  img.src = cover.url
  if (cover.kind === 'logo') {
    const host = new URL(site.url).hostname.replace(/^www\./, '')
    art.append(el('span', 'cover-logo-badge', img), el('span', 'cover-logo-host', el('bdi', '', host)))
  } else {
    art.append(img)
  }
  return art
}
function frame(site) {
  const box = $('frame')
  const key = site.id + '/' + site.version + '/' + (site.cover?.url || '')
  if (box.dataset.key === key) return
  box.dataset.key = key
  if (site.external) {
    box.replaceChildren(artwork(site, { eager: true, withCopy: true }))
  } else {
    const frame = el('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.title = site.name + ' · 互动预览'
    frame.src = site.url
    box.replaceChildren(frame)
  }
}

function filtered() {
  const words = norm($('search').value.trim()).split(/\s+/)
  const topic = collections.find((c) => c.title === category)
  const matches = state.sites.filter((site) => {
    if (!matchesLanguage(site) || !siteNetwork.matches(site,network) || savedOnly && !saved.has(site.id)) return false
    if (!(topic ? topic.match(site) : category === '全部' || category === site.type)) return false
    const source = norm(
      [
        site.name,
        site.type,
        site.language,
        site.author,
        site.creator?.name,
        site.creator?.github,
        site.url,
        site.description,
        site.task,
        site.expected,
        site.device,
        site.login,
        ...collections.filter((c) => c.match(site)).map((c) => c.title),
      ].join(' ')
    )
    return words.every((word) => source.includes(word))
  })
  let focus
  if (preference && !savedOnly) {
    const relevant = new Set(), signals = []
    for (const site of state.sites) {
      const weight = (saved.has(site.id) ? 2 : 0) + (state.likes.includes(site.id) ? 3 : 0)
      if (weight) {
        relevant.add(site.type)
        signals.push([siteLanguage.of(site), weight])
      }
    }
    focus = !language && siteLanguage.profile(signals,preferredLanguage)
    const score = site => (relevant.has(site.type) ? 2 : 0) +
      (focus && siteLanguage.of(site).includes(focus.name) ? (preferredLanguage==='auto' ? 1 : 3) : 0)
    matches.sort((a, b) => score(b) - score(a))
  }
  const hidden = matches.filter((s) => !supports(s)).length
  return { hidden, list: showAll ? matches : matches.filter(supports), focus }
}

function reset(keepLanguage = false) {
  $('search').value = ''
  if (!keepLanguage) language = ''
  category = '全部'
  selection = null
  limit = 12
  showAll = false
}

function filters() {
  const buttons = categories.map((name) => {
    const node = button(
      name,
      () => {
        category = name
        limit = 12
        selection = null
        paint()
      },
      'chip'
    )
    node.ariaPressed = String(category === name)
    return node
  })
  const lang = el('select', 'language-filter')
  lang.id = 'lang'
  lang.setAttribute('aria-label','按语言筛选')
  const pool = state.sites.filter(s=>!savedOnly || saved.has(s.id))
  siteLanguage.options(lang, pool.filter(s=>siteNetwork.matches(s,network)), language)
  lang.onchange = () => {
    language = lang.value
    selection = null
    limit = 12
    paint()
    $('lang').focus({preventScroll:true})
  }
  const net = el('select', 'language-filter')
  net.id = 'net'
  net.setAttribute('aria-label','按网络条件筛选')
  siteNetwork.options(net, pool.filter(matchesLanguage), network, false)
  net.onchange = () => {
    network = net.value
    siteNetwork.remember(network)
    selection = null
    limit = 12
    paint()
    $('net').focus({preventScroll:true})
  }
  const controls = row(lang, net)
  controls.classList.add('discovery-options')
  buttons.push(controls)
  if (savedOnly) {
    const dirSaves = state.user && Array.isArray(state.savedDirectory) ? state.savedDirectory : []
    const download = button(
      '导出收藏',
      () => {
        const items = [
          ...state.sites.filter((s) => saved.has(s.id)).map(({ name, url, author }) => ({ name, url, author })),
          ...dirSaves.map(({ name, url }) => ({ name, url, author: new URL(url).hostname })),
        ]
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
        )
        const a = Object.assign(el('a'), { href: url, download: 'webshow-saved.json' })
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
      },
      'link sort'
    )
    download.disabled = !state.sites.some((s) => saved.has(s.id)) && !dirSaves.length
    controls.append(download)
    const bookmarkList = [
      ...state.sites.filter((s) => saved.has(s.id) && validBookmarkUrl(s.url)),
      ...dirSaves.filter((d) => validBookmarkUrl(d.url)),
    ]
    const bookmarks = button(
      '导出书签 HTML',
      () => downloadBookmarks(bookmarkList),
      'link sort'
    )
    bookmarks.disabled = !bookmarkList.length
    controls.append(bookmarks)
    if (state.user) {
      ensureLocalCatalogues()
      const localUrls = pendingLocalUrls()
      if (localUrls.length) {
        controls.append(
          button(
            '导入本机收藏',
            async () => {
              const res = await request('/api/saves/import', { urls: localUrls })
              for (const u of localUrls) dismissedLocalUrls.add(u)
              Object.assign(state, {
                likes: res.likes,
                saves: res.saves,
                savedDirectory: res.savedDirectory,
                unread: res.unread,
              })
              saved = new Set(state.saves)
              toast('已同步 ' + res.imported + ' 个本机收藏')
              paint()
            },
            'link sort'
          )
        )
      }
    }
  } else {
    const sort = button(
      preference ? '按兴趣优先' : '默认排序',
      () => {
        const mode = el('select')
        mode.add(new Option('自动','auto'))
        mode.add(new Option('不限语言','off'))
        for (const name of siteLanguage.names) mode.add(new Option('优先'+name,name))
        mode.value = preferredLanguage
        modal(
          '作品排序',
          button('默认排序', () => choose(false)),
          hint('优先展示最近复核的独立网站，再展示站内作品。'),
          el('label','field','推荐语言',mode),
          button('按兴趣优先', () => choose(true)),
          hint('按兴趣优先会参考收藏和点赞的作品类型。自动模式也会参考浏览器语言和常用语言。语言筛选始终优先。')
        )
        function choose(on) {
          preference = on
          if (on) {
            preferredLanguage = mode.value
            local(currentPreference()+'-language', preferredLanguage)
          }
          local(currentPreference(), on)
          selection = null
          close()
          paint()
        }
      },
      'link sort'
    )
    sort.append(icon('next'))
    controls.append(sort)
  }
  $('filters').replaceChildren(...buttons)
}

function renderTiles(list) {
  const others = list.filter((s) => s.id !== selection)
  $('browse').hidden = !others.length
  $('count').textContent = '另有 ' + others.length + ' 件作品'
  $('tiles').replaceChildren(
    ...others.slice(0, limit).map((site) => {
      const tile = button(
        '',
        () => {
          selection = site.id
          paint()
          $('name').focus({ preventScroll: true })
          $('feature').scrollIntoView({ block: 'nearest' })
        },
        'tile'
      )
      tile.append(
        artwork(site),
        el(
          'div',
          'tile-body',
          el('small', '', site.type + ' · ' + site.language + ' · ' + siteNetwork.label(site)),
          el('strong', '', site.name),
          el('span', '', site.author)
        ),
        icon('arrow')
      )
      return tile
    })
  )
  $('load-more').hidden = limit >= others.length
}

function savedDirectoryMatches() {
  if (!savedOnly || !state.user || !Array.isArray(state.savedDirectory)) return []
  const words = norm($('search').value.trim()).split(/\s+/).filter(Boolean)
  return state.savedDirectory.filter((entry) =>
    words.every((word) => norm(entry.name + ' ' + entry.url).includes(word))
  )
}

function renderSavedDirectory(entries) {
  let section = $('saved-directory')
  if (!section) {
    section = el('section')
    section.id = 'saved-directory'
    $('discover-page').append(section)
  }
  if (!entries.length) {
    section.hidden = true
    section.replaceChildren()
    return
  }
  section.hidden = false
  section.replaceChildren(
    row(el('h2', '', '网站库与选刊收藏'), el('span', 'muted', entries.length + ' 站')),
    el(
      'div',
      'saved-directory-grid',
      ...entries.map((entry) => {
        const host = new URL(entry.url).hostname
        const commentLink = Object.assign(el('a', 'link', '评论'), {
          href: '/#comments/' + encodeURIComponent(entry.url),
        })
        const unsave = button('取消收藏', async () => {
          Object.assign(state, await request(actionPath(entry, 'save'), { on: false }))
          saved = new Set(state.saves)
          toast('已取消收藏')
          paint()
        })
        return el(
          'article',
          'panel saved-directory-card',
          el('strong', '', entry.name),
          el('span', 'muted', host),
          el('div', 'row saved-directory-actions', link('打开原站', entry.url), commentLink, unsave)
        )
      })
    )
  )
}

function paint() {
  if (!ready || !inDiscovery()) return
  const { list, hidden } = filtered()
  const dirEntries = savedDirectoryMatches()
  const hasAnyContent = list.length > 0 || dirEntries.length > 0
  const collection = collections.find((c) => c.title === category)
  $('headline').textContent = savedOnly ? '我的收藏' : collection?.title || '发现独立网站'
  $('topics').hidden = savedOnly
  $('topics').ariaPressed = String(Boolean(collection))
  if ($('nominate')) $('nominate').hidden = savedOnly
  filters()
  const restriction = $('restriction')
  restriction.hidden = !hidden && !showAll
  restriction.querySelector('span').textContent = showAll
    ? '已显示全部设备的作品。'
    : '已隐藏 ' + hidden + ' 个仅适合' + (small.matches ? '桌面' : '手机') + '的作品。'
  const toggle = restriction.querySelector('button')
  toggle.textContent = showAll ? '只看适配作品' : '显示全部设备'
  toggle.onclick = () => {
    showAll = !showAll
    paint()
  }
  $('feature').hidden = !list.length
  $('loading').hidden = hasAnyContent
  $('shuffle').disabled = list.length < 2
  if (!list.length) {
    $('browse').hidden = true
    $('frame').replaceChildren()
    delete $('frame').dataset.key
    for (const id of ['expand', 'open']) $(id).removeAttribute('href')
    if (!hasAnyContent) {
      const none = savedOnly && !saved.size && !(state.user && state.savedDirectory?.length)
      $('loading').replaceChildren(
        hint(none ? '还没有收藏。点击作品旁的书签，留到下次看。' : '没有符合条件的作品。'),
        button(none ? '去发现' : '清除筛选', () => {
          reset()
          if (none) location.hash = 'discover'
          else {
            network = ''
            siteNetwork.remember('')
            paint()
          }
        })
      )
      if (savedOnly && !state.user)
        $('loading').append(hint('游客收藏保存在当前浏览器。登录后可跨设备收藏。'))
    }
    renderSavedDirectory(dirEntries)
    remember()
    return
  }
  const site = list.find((s) => s.id === selection) || list[0]
  selection = site.id
  if (!seen.has(site.id)) {
    seen.add(site.id)
    tab('viewed', [...seen])
  }
  const remaining = list.filter((s) => !seen.has(s.id)).length
  $('shuffle').title = remaining ? '还有 ' + remaining + ' 件没看过的作品' : '这一组已经看完'
  const index = list.indexOf(site)
  const addr = new URL(site.url)
  $('address').textContent = site.external ? addr.host + addr.pathname : 'Webshow  /  ' + site.name
  $('address').title = site.url
  $('name').textContent = site.name
  $('category').textContent = site.type + ' · ' + site.language + ' · ' + siteNetwork.label(site)
  $('category').title = siteNetwork.detail(site)
  $('source').textContent = site.external ? (site.verified ? '作者已认领' : site.creator ? '作者自荐' : '人工收录') : '本站作品'
  const person = site.creator
  $('author').replaceChildren(site.author)
  if (person) {
    if (person.name === site.author) $('author').replaceChildren()
    $('author').append(personButton(person), followButton(person))
  }
  $('description').textContent = site.description
  $('task').textContent = site.task + ' ' + site.expected
  $('open').href = $('expand').href = site.url
  $('open').replaceChildren(site.external ? '打开作者原站' : '单独打开作品', icon('arrow'))
  const marked = saved.has(site.id)
  $('save').ariaPressed = String(marked)
  $('save').replaceChildren(icon('save'), marked ? '已收藏' : '收藏')
  $('like').ariaPressed = String(state.likes.includes(site.id))
  $('like').replaceChildren(icon('like'), site.likes ? '赞 ' + site.likes : '点赞')
  $('discuss').replaceChildren(icon('comment'), '评论 ' + site.replies)
  $('position').textContent = index + 1 + ' / ' + list.length
  $('prev').disabled = $('next').disabled = list.length < 2
  frame(site)
  renderTiles(list)
  renderSavedDirectory(dirEntries)
  remember()
}

function shuffle() {
  const { list, focus } = filtered()
  if (list.length < 2) return
  const fresh = list.filter((site) => site.id !== selection && !seen.has(site.id))
  function choose(candidates) {
    const pool = siteLanguage.draw(candidates, focus)
    selection = pool[Math.floor(Math.random() * pool.length)].id
    paint()
  }
  if (fresh.length) return choose(fresh)
  modal(
    '这一组已看完',
    hint('本次浏览已看过当前筛选中的 ' + list.length + ' 件作品。可以再随机逛一轮，或换个分类。'),
    row(
      button(
        '再看一轮',
        () => {
          close()
          for (const site of list) seen.delete(site.id)
          seen.add(selection)
          choose(list.filter((site) => site.id !== selection))
        },
        'primary'
      ),
      button('换个分类', () => {
        close()
        reset()
        paint()
        $('filters').querySelector('button')?.focus()
      })
    )
  )
}

function advance(offset) {
  const { list } = filtered()
  if (list.length < 2) return
  const index = list.findIndex((s) => s.id === selection)
  selection = list[(index + offset + list.length) % list.length].id
  paint()
}

function remember() {
  if (ready && inDiscovery())
    tab('view', {
      filter: category,
      language,
      network,
      id: selection,
      search: $('search').value,
      scroll: window.scrollY,
      showAll,
      small: small.matches,
    })
}

export function showWork(id) {
  reset()
  network = ''
  previousView = false
  selection = id
  showAll = Boolean(current() && !supports(current()))
  close()
  if (location.hash !== '#discover') location.hash = 'discover'
  else paint()
  window.scrollTo(0, 0)
}

export function display(savedPage = false) {
  saved = state.user ? new Set(state.saves) : readSaved([...saved])
  preference = Boolean(local(currentPreference()))
  const mode = local(currentPreference()+'-language')
  preferredLanguage = [...siteLanguage.names,'off'].includes(mode) ? mode : 'auto'
  if (previousView === undefined) {
    $('search').value = shared ? '' : initial.search || ''
    if (shared && !current()) {
      toast('此作品已暂停推荐或暂不可用。')
      selection = null
    }
    if (shared && current()) showAll = !supports(current())
    if (shared) history.replaceState(null, '', '/' + location.hash)
  } else if (previousView !== savedPage) reset()
  savedOnly = previousView = savedPage
  ready = true
  paint()
  if (scroll) {
    window.scrollTo(0, scroll)
    scroll = null
  }
}

function openNominationModal() {
  modal(
    '投递好站线索',
    hint('无需登录。线索仅进入审核员内部队列，人工实测通过后才会公开收录。'),
    form(
      [
        field('公开页面地址 (HTTPS)', 'url', {
          type: 'url',
          max: 2048,
          placeholder: 'https://…',
        }),
        field('进去先试哪一步 / 推荐看点', 'pitch', {
          type: 'textarea',
          max: 200,
          placeholder: '例如：拖动滑块看波形变化，适合信号处理入门。',
        }),
        el(
          'div',
          'pair',
          field('站名（选填）', 'title', {
            max: 60,
            required: false,
            placeholder: '例如：交互式信号实验室',
          }),
          field('高校线索（选填）', 'campusHint', {
            max: 40,
            required: false,
            placeholder: '例如：某大学课程页',
          })
        ),
      ],
      '投递线索',
      async (body) => {
        await request('/api/nominations', body)
        close()
        toast('线索已收到，感谢分享。')
      }
    )
  )
}

export function setupDiscovery(refreshData) {
  refresh = refreshData
  document.querySelector('.search').prepend(icon('search'))
  $('shuffle').prepend(icon('shuffle'))
  $('topics').prepend(icon('topics'))
  if (!$('nominate')) {
    const btn = el('button', 'link', icon('plus'), '投递好站线索')
    btn.id = 'nominate'
    btn.type = 'button'
    btn.onclick = openNominationModal
    $('topics').after(btn)
  }
  for (const id of ['prev', 'next', 'more', 'expand']) $(id).append(icon(id === 'expand' ? 'arrow' : id))
  $('load-more').onclick = () => {
    limit += 12
    paint()
  }
  $('prev').onclick = () => advance(-1)
  $('next').onclick = () => advance(1)
  $('shuffle').onclick = shuffle
  $('topics').onclick = () =>
    modal(
      '主题合集',
      ...collections.map((c) => {
        const count = state.sites.filter((site) => matchesLanguage(site) && siteNetwork.matches(site,network) && c.match(site) && (showAll || supports(site))).length
        const node = button(
          '',
          () => {
            reset(true)
            category = c.title
            close()
            paint()
          },
          'topic'
        )
        node.append(group(el('strong', '', c.title + ' · ' + count), hint(c.copy)), icon('right'))
        node.disabled = !count
        return node
      })
    )
  $('search').oninput = () => {
    limit = 12
    paint()
  }
  $('like').onclick = guard($('like'), async () => {
    if (!state.user) return login()
    const site = current()
    const on = !state.likes.includes(site.id)
    Object.assign(state, await request(actionPath(site, 'like'), { on }))
    site.likes += on ? 1 : -1
    paint()
  })
  $('save').onclick = guard($('save'), async () => {
    const site = current()
    const on = !saved.has(site.id)
    if (state.user) {
      Object.assign(state, await request(actionPath(site, 'save'), { on }))
      saved = new Set(state.saves)
    } else {
      if (on) saved.add(site.id)
      else saved.delete(site.id)
      if (!local('saved', [...saved])) toast('浏览器存储不可用，收藏只保留到当前页面关闭。')
      else if (on) toast('已收藏到本浏览器。')
    }
    paint()
  })
  $('discuss').onclick = guard($('discuss'), () => discuss(current(), refresh))
  $('more').onclick = () => more(current(), refresh)
  for (const key of ['open', 'expand'])
    $(key).addEventListener('click', () => {
      remember()
      void request(actionPath(current(), 'open'), {}, { keepalive: true }).catch(() => {})
    })
  small.addEventListener('change', () => {
    showAll = false
    paint()
  })
  window.addEventListener('pagehide', remember)
  window.addEventListener('keydown', (event) => {
    if (
      !ready ||
      !inDiscovery() ||
      $('dialog').open ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target.closest('input,textarea,button,a,select')
    )
      return
    if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      advance(['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1)
    }
  })
  let start
  $('feature').addEventListener('pointerdown', (e) => {
    start =
      e.pointerType === 'touch' && e.target.closest('.bar,.steps,.art') && !e.target.closest('a,button')
        ? e
        : null
  })
  $('feature').addEventListener('pointercancel', () => {
    start = null
  })
  $('feature').addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.pointerId) return
    const dy = e.clientY - start.clientY,
      dx = e.clientX - start.clientX
    start = null
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.5) advance(dy < 0 ? 1 : -1)
  })
}
