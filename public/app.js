import { setupStudio } from './studio.js'
import { submissionChoices } from './choices.js'

const byId = (id) => document.getElementById(id)
const offline = globalThis.webshowOffline
let previewFrame

// Some browsers disable storage for local files. The open tab still works in memory.
function storage(name) {
  const memory = new Map()
  let available = true
  return {
    getItem(key) {
      if (available) {
        try { return window[name].getItem(key) } catch { available = false }
      }
      return memory.get(key)
    },
    setItem(key, value) {
      memory.set(key, value)
      if (available) {
        try { window[name].setItem(key, value) } catch { available = false }
      }
    },
    removeItem(key) {
      memory.delete(key)
      if (available) {
        try { window[name].removeItem(key) } catch { available = false }
      }
    },
  }
}
const session = storage('sessionStorage')
const local = storage('localStorage')
// Offline submissions exist only in this document. Don't restore a search
// pointing to an item that disappeared when the file was reopened.
const temporaryEntry = (id) => offline && id?.startsWith('entry-')
if (temporaryEntry(session.getItem('webshow-current'))) {
  for (const key of ['current', 'search', 'filter', 'scroll']) session.removeItem('webshow-' + key)
}
const labels = { pending: '等待首检', active: '推荐中', paused: '已暂停', ready: '复检通过 · 待恢复' }
const filters = ['全部', ...submissionChoices.type, '收藏']
for (const [field, options] of Object.entries(submissionChoices)) {
  const select = byId('entry-' + field)
  for (const label of options) select.add(new Option(label, label))
}
const topics = [
  { key: 'science', name: '动手学科学', themes: ['orbit', 'notes', 'sampling'], summary: '调参数、读笔记，在实验里理解科学。' },
  { key: 'design', name: '设计工具箱', themes: ['palette', 'aspect'], summary: '从挑一款颜色到定下画幅尺寸。' },
  { key: 'night', name: '夜空漫游', themes: ['orbit', 'lights'], summary: '看行星绕行，给夜里的城市点盏灯。' },
]
const defaultTitle = byId('discover-title').firstChild.textContent
const defaultSubtitle = byId('discover-subtitle').textContent
const narrowScreen = window.matchMedia('(max-width: 680px)')
let includeOtherDevices = false
let sites = []
let searchIndex = new Map()
let selection = session.getItem('webshow-current') || ''
const seen = new Set()
let roundScope
function readSaved() {
  try {
    const ids = JSON.parse(local.getItem('webshow-saved') || '[]')
    if (Array.isArray(ids)) return new Set(ids.filter((id) => typeof id === 'string' && !temporaryEntry(id)))
  } catch { /* A partial or outdated record should not block the discovery page. */ }
  return new Set()
}
let saved = readSaved()
let filter = session.getItem('webshow-filter')
if (!filters.includes(filter) && !topics.some((topic) => topic.name === filter)) filter = '全部'
byId('search').value = session.getItem('webshow-search') || ''
let returnY = Number(session.getItem('webshow-scroll'))
let feedLoaded = false
let view = 'discover'
let actionPending = false
let feedRequest = 0
let auditRequest = 0
let touchStart
const demoSelect = byId('demo-select')

function element(tag, css, text) {
  const node = document.createElement(tag)
  if (css) node.className = css
  if (text) node.textContent = text
  return node
}

function normalize(value) {
  return value.normalize('NFKC').toLowerCase()
}

function indexSite(site) {
  const memberships = topics.filter((topic) => topic.themes.includes(site.theme))
  const fields = [site.name, site.author, site.type, site.description, site.task, site.expected,
    site.device, site.login || '无需登录', site.address ?? site.url, ...memberships.map((topic) => topic.name)]
  return [site.id, normalize(fields.join(' '))]
}

function suitsScreen(site) {
  return site.device !== (narrowScreen.matches ? '仅桌面' : '仅手机')
}

function results() {
  const words = normalize(byId('search').value).trim().split(/\s+/)
  const topic = topics.find(({ name }) => name === filter)
  const matches = sites.filter((site) => {
    const matchesFilter = topic ? topic.themes.includes(site.theme)
      : filter === '全部' || filter === site.type || (filter === '收藏' && saved.has(site.id))
    return matchesFilter && words.every((word) => searchIndex.get(site.id).includes(word))
  })
  const compatible = matches.filter(suitsScreen)
  return { visible: includeOtherDevices ? matches : compatible, restricted: matches.length - compatible.length }
}

function select(id) {
  selection = id
  renderFeed()
}

function advance(offset) {
  const { visible } = results()
  if (visible.length < 2) return
  const index = visible.findIndex(({ id }) => id === selection)
  select(visible[(index + offset + visible.length) % visible.length].id)
}

function externalCard(site) {
  const card = element('div', 'external-card')
  const mark = element('span', 'external-mark', '↗')
  mark.setAttribute('aria-hidden', 'true')
  card.append(mark, element('small', '', '独立网站 · 人工收录'),
    element('strong', '', new URL(site.url).hostname),
    element('p', '', [site.device, site.login].join(' · ')),
    element('small', '', '点「打开作者原站」访问此页面，需要联网。'))
  return card
}

function queuePreview(wrapper, site) {
  const loading = element('div', 'preview-loading', '正在打开作品…')
  wrapper.setAttribute('aria-busy', 'true')
  wrapper.replaceChildren(loading)
  // Commit the latest selection after layout. Rapid search and swipe changes
  // should not start a new browsing context for each intermediate result.
  previewFrame = requestAnimationFrame(() => {
    const iframe = element('iframe')
    iframe.title = `${site.name} · 原站预览`
    iframe.setAttribute('sandbox', 'allow-scripts')
    iframe.addEventListener('load', () => {
      if (!loading.isConnected) return
      // Give the new frame time to paint and receive input before uncovering
      // it. Only the current preview may finish the transition.
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      const reveal = loading.animate({ opacity: [1, 0] }, { duration: 150, easing: still ? 'step-end' : 'ease-out' })
      reveal.onfinish = reveal.oncancel = () => {
        if (!loading.isConnected) return
        loading.remove()
        wrapper.removeAttribute('aria-busy')
      }
    }, { once: true })
    iframe.src = site.url
    wrapper.prepend(iframe)
  })
}

function renderFeed() {
  const { visible, restricted } = results()
  const scope = JSON.stringify([filter, normalize(byId('search').value).trim(), includeOtherDevices, narrowScreen.matches])
  if (roundScope !== scope) {
    seen.clear()
    roundScope = scope
  }
  // A background inspection can suspend or restore a work mid-round.
  const eligible = new Set(visible.map(({ id }) => id))
  for (const id of seen) if (!eligible.has(id)) seen.delete(id)
  byId('device-note').hidden = !restricted && !includeOtherDevices
  const other = narrowScreen.matches ? '桌面' : '手机'
  byId('device-message').textContent = includeOtherDevices ? '正在显示所有设备的作品。'
    : '已隐藏 ' + restricted + ' 个仅适合' + other + '的作品。'
  byId('device-toggle').textContent = includeOtherDevices ? '只看适配作品' : '显示全部设备'
  const site = visible.find(({ id }) => id === selection) ?? visible[0]
  byId('feature').hidden = !site
  byId('empty').hidden = Boolean(site)
  byId('browse').hidden = visible.length < 2
  byId('shuffle').disabled = visible.length < 2
  byId('feature').classList.toggle('can-swipe', visible.length > 1)
  const wrapper = byId('frame-wrap')
  if (!site) {
    cancelAnimationFrame(previewFrame)
    wrapper.replaceChildren()
    wrapper.removeAttribute('aria-busy')
    byId('tiles').replaceChildren()
    for (const id of ['open-site', 'preview-link']) byId(id).removeAttribute('href')
    delete wrapper.dataset.site
    byId('empty-message').textContent = !sites.length ? '暂无可推荐作品，请稍后重试或查看巡检台。'
      : filter === '收藏' && !saved.size ? '还没有收藏。遇到喜欢的作品，点「收藏」就能在这里找到。' : '没有符合条件的作品。'
    byId('reset').hidden = !sites.length
    return
  }
  selection = site.id
  seen.add(selection)
  byId('round-status').textContent = seen.size === visible.length
    ? '本轮已看完，再点随机开始新一轮'
    : `本轮已看 ${seen.size} / ${visible.length}`
  session.setItem('webshow-current', site.id)
  const previewKey = `${site.id}:${site.previewVersion}`
  if (wrapper.dataset.site !== previewKey) {
    cancelAnimationFrame(previewFrame)
    if (site.external) {
      wrapper.removeAttribute('aria-busy')
      wrapper.replaceChildren(externalCard(site))
    } else {
      queuePreview(wrapper, site)
    }
    wrapper.dataset.site = previewKey
  }
  const url = new URL(site.url)
  byId('address').textContent = site.address ?? url.host + url.pathname
  byId('address').title = site.address ?? site.url
  byId('category').textContent = site.type
  byId('work-name').textContent = site.name
  byId('author').textContent = site.author
  byId('description').textContent = site.description
  byId('task').textContent = [site.task, site.expected].filter(Boolean).join(' ')
  byId('open-label').textContent = offline && !site.external ? '单独打开作品' : '打开作者原站'
  byId('preview-link').ariaLabel = offline && !site.external ? '在新标签页打开示例作品' : '在新标签页打开作者原站'
  byId('open-site').href = byId('preview-link').href = site.url
  byId('position').textContent = `${visible.indexOf(site) + 1} / ${visible.length}`
  byId('prev').disabled = byId('next').disabled = visible.length < 2
  byId('save').ariaPressed = String(saved.has(site.id))
  byId('save-label').textContent = saved.has(site.id) ? '已收藏' : '收藏'
  byId('tiles').replaceChildren(...visible.filter(({ id }) => id !== site.id).map((item) => {
    const tile = element('button', 'tile')
    const art = element('span', `tile-art ${item.theme}`)
    art.setAttribute('aria-hidden', 'true')
    const copy = element('span', 'tile-copy')
    const category = element('small', '', item.type)
    if (seen.has(item.id)) category.append(element('span', 'viewed', '已看'))
    copy.append(category, element('strong', '', item.name))
    const arrow = element('span', 'tile-arrow', '→')
    arrow.setAttribute('aria-hidden', 'true')
    tile.append(art, copy, arrow)
    tile.onclick = () => {
      select(item.id)
      byId('work-name').focus({ preventScroll: true })
      byId('feature').scrollIntoView({ block: 'nearest' })
    }
    return tile
  }))
}

const snapshots = new Map()
async function fetchJSON(path, method = 'GET', body) {
  if (offline) return offline.request(path, method, body)
  const previous = method === 'GET' && snapshots.get(path)
  const options = body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}
  if (previous) options.headers = { 'If-None-Match': previous.tag }
  const response = await fetch(path, { method, ...options })
  if (response.status === 304 && previous) return previous.data
  const data = await response.json()
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status })
  const tag = response.headers.get('etag')
  if (method === 'GET' && tag && snapshots.get(path) === previous) snapshots.set(path, { tag, data })
  return data
}

function displaySites(next) {
  feedLoaded = true
  sites = next
  searchIndex = new Map(sites.map(indexSite))
  updateTopics()
  renderFeed()
  if (returnY && sites.length && view === 'discover') {
    window.scrollTo(0, returnY)
    returnY = 0
  }
}

async function refreshFeed(changed) {
  const request = ++feedRequest
  // A confirmed edit or withdrawal is authoritative even if the next GET fails.
  if (changed && changed.status !== 'active' && sites.some(({ id }) => id === changed.id)) {
    displaySites(sites.filter(({ id }) => id !== changed.id))
  }
  const data = await fetchJSON('/api/feed')
  if (request !== feedRequest) return
  if (feedLoaded && (sites === data.sites || (offline && JSON.stringify(sites) === JSON.stringify(data.sites)))) return
  displaySites(data.sites)
}

function restoreSite({ id, revision }) {
  return perform(`/api/audit/${id}/restore?revision=${revision}`, '正在恢复推荐…')
}

function renderDemo(audited, demos) {
  const demo = audited.find(({ id }) => id === demoSelect.value)
  byId('demo-task').textContent = `巡检任务 · ${demo.task}`
  byId('demo-version').textContent = `原站 v${demo.revision} · ${demo.broken ? demos[demo.id] : '功能正常'}`
  byId('break').disabled = actionPending || Boolean(demo.broken)
  byId('fix').disabled = actionPending || !demo.broken
  byId('restore').disabled = actionPending || demo.status !== 'ready'
  byId('restore').onclick = () => restoreSite(demo)
}

function renderAudit({ sites: audited, events, interval, running, demos }) {
  if (!demoSelect.options.length) {
    for (const { id, name } of audited) {
      if (demos[id]) demoSelect.add(new Option(name, id))
    }
  }
  demoSelect.disabled = actionPending
  demoSelect.onchange = () => renderDemo(audited, demos)
  renderDemo(audited, demos)
  byId('scan').disabled = actionPending || running
  byId('transient').disabled = actionPending || running
  byId('audit-status').textContent = running ? '正在使用浏览器检查原站…'
    : interval ? `自动巡检间隔 ${interval / 1000} 秒` : '仅手动巡检'
  byId('health').replaceChildren(...audited.map((site) => {
    const row = element('div', 'health-row')
    const head = element('div', 'health-heading')
    head.append(element('strong', '', site.name), element('span', `status ${site.status}`, labels[site.status]))
    let detail = site.checked_at ? `已查 v${site.checked_revision} · ${localTime(site.checked_at)}` : '等待浏览器检查'
    if (site.checked_revision !== site.revision) detail += ` · 当前 v${site.revision}`
    row.append(head, element('small', '', detail))
    if (site.reason) row.append(element('small', 'reason', site.reason))
    if (site.status === 'ready' && !demos[site.id]) {
      const restore = element('button', 'action', '恢复推荐')
      restore.disabled = actionPending
      restore.onclick = () => restoreSite(site)
      head.append(restore)
    }
    return row
  }))
  const names = new Map(audited.map(({ id, name }) => [id, name]))
  byId('log').replaceChildren(...events.map(({ site_id, time, action, detail }) => {
    const row = element('li')
    row.append(element('time', '', localTime(time)), element('strong', '', action),
      element('span', '', `${names.get(site_id)} · ${detail}`))
    return row
  }))
}

function localTime(time) {
  return new Date(time).toLocaleTimeString('zh-CN', { hour12: false })
}

async function refreshAudit() {
  const request = ++auditRequest
  const data = await fetchJSON('/api/audit')
  if (request === auditRequest) renderAudit(data)
}

async function perform(path, message) {
  if (actionPending) return
  actionPending = true
  for (const id of ['scan', 'demo-select', 'break', 'fix', 'restore', 'transient']) byId(id).disabled = true
  byId('audit-status').textContent = message
  let error
  try {
    await fetchJSON(path, 'POST')
  } catch (failure) {
    error = failure.message
  } finally {
    actionPending = false
    await refresh().catch((failure) => { error ??= failure.message })
    if (error) byId('audit-status').textContent = error
  }
}

async function refresh() {
  await Promise.all([refreshFeed(), view === 'audit' && refreshAudit(), view !== 'discover' && studio.refresh()])
}

function refreshViews() {
  void refresh().catch(() => {
    if (view === 'audit') byId('audit-status').textContent = '无法连接本地巡检服务。'
    else if (view === 'submit') {
      byId('studio-status').hidden = false
      byId('studio-status').textContent = '无法读取投稿记录，请稍后重试。'
    }
    else if (!sites.length) {
      feedLoaded = false
      byId('empty-message').textContent = '无法连接本地发现服务。'
    }
  })
}

const views = ['discover', 'submit', 'audit']
function openTab(name) {
  view = name
  byId('review-status').hidden = true
  byId('studio-status').hidden = true
  for (const id of views) {
    byId(id).hidden = id !== view
    byId(id + '-tab').classList.toggle('selected', id === view)
    byId(id + '-tab').ariaPressed = String(id === view)
  }
  refreshViews()
}

function applyFilter(name) {
  filter = name
  session.setItem('webshow-filter', name)
  renderFilters()
  const current = byId('filters').querySelector('[aria-pressed=true]') ?? byId('topics-open')
  current.focus({ preventScroll: true })
  renderFeed()
}

function clearSearch() {
  byId('search').value = ''
  session.removeItem('webshow-search')
}

const topicButtons = topics.map((topic) => {
  const button = element('button', 'topic-option')
  const art = element('span', 'topic-art ' + topic.key)
  art.setAttribute('aria-hidden', 'true')
  const copy = element('span', 'topic-copy')
  const count = element('small')
  const title = element('strong', '', topic.name)
  title.append(count)
  copy.append(title, element('span', '', topic.summary))
  const arrow = element('span', 'topic-arrow', '→')
  arrow.setAttribute('aria-hidden', 'true')
  button.append(art, copy, arrow)
  button.onclick = () => {
    byId('topic-dialog').close()
    clearSearch()
    selection = ''
    applyFilter(topic.name)
  }
  byId('topic-list').append(button)
  return { topic, count, button }
})

function updateTopics() {
  for (const { topic, count, button } of topicButtons) {
    const total = sites.filter((site) => topic.themes.includes(site.theme) && (includeOtherDevices || suitsScreen(site))).length
    button.disabled = !total
    button.ariaPressed = String(filter === topic.name)
    count.textContent = total + ' 个作品'
  }
}
byId('topics-open').onclick = () => byId('topic-dialog').showModal()

function setDeviceMode(includeAll) {
  includeOtherDevices = includeAll
  updateTopics()
  renderFeed()
}
byId('device-toggle').onclick = () => setDeviceMode(!includeOtherDevices)
narrowScreen.addEventListener('change', () => setDeviceMode(false))

function renderFilters() {
  const topic = topics.find(({ name }) => name === filter)
  byId('topics-open').ariaPressed = String(Boolean(topic))
  byId('discover-title').firstChild.textContent = topic?.name ?? defaultTitle
  byId('discover-subtitle').textContent = topic?.summary ?? defaultSubtitle
  updateTopics()
  byId('filters').replaceChildren(...filters.map((name) => {
    const option = element('button', name === filter ? 'filter selected' : 'filter', name)
    option.ariaPressed = String(name === filter)
    option.onclick = () => applyFilter(name)
    return option
  }))
}

const studio = setupStudio({
  request: fetchJSON, element, offline: Boolean(offline), refreshFeed, openTab,
  showEntry(id) {
    selection = id
    if (sites.some((site) => site.id === id && !suitsScreen(site))) includeOtherDevices = true
    clearSearch()
    openTab('discover')
    applyFilter('全部')
    byId('feature').scrollIntoView({ block: 'nearest' })
  },
})
for (const id of views) byId(id + '-tab').onclick = () => openTab(id)
byId('prev').onclick = () => advance(-1)
byId('next').onclick = () => advance(1)
byId('shuffle').onclick = () => {
  const { visible } = results()
  if (visible.length < 2) return
  let pool = visible.filter(({ id }) => !seen.has(id))
  if (!pool.length) {
    seen.clear()
    pool = visible.filter(({ id }) => id !== selection)
  }
  select(pool[Math.floor(Math.random() * pool.length)].id)
}
byId('search').oninput = () => {
  session.setItem('webshow-search', byId('search').value)
  renderFeed()
}
byId('reset').onclick = () => {
  clearSearch()
  applyFilter('全部')
}
byId('save').onclick = () => {
  if (saved.has(selection)) saved.delete(selection)
  else saved.add(selection)
  local.setItem('webshow-saved', JSON.stringify([...saved].filter((id) => !temporaryEntry(id))))
  renderFeed()
}
byId('scan').onclick = () => perform('/api/audit/scan', '正在使用浏览器检查原站…')
byId('break').onclick = () => perform(`/api/demo/${demoSelect.value}/break`, '正在发布故障版本…')
byId('fix').onclick = () => perform(`/api/demo/${demoSelect.value}/fix`, '正在发布修复版本…')
byId('transient').onclick = () => perform(`/api/demo/${demoSelect.value}/transient`, '正在模拟断连并重新检查…')

document.addEventListener('keydown', (event) => {
  if (view !== 'discover' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      document.querySelector('dialog[open]')) return
  if (event.key === 'Escape' && event.target === byId('search') && event.target.value) {
    event.preventDefault()
    clearSearch()
    renderFeed()
    return
  }
  if (event.target.closest('input, select, textarea, [contenteditable]')) return
  if (event.key === '/') {
    event.preventDefault()
    byId('search').focus({ preventScroll: true })
    byId('search').scrollIntoView({ block: 'center' })
    return
  }
  if (event.target.closest('button, a')) return
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  advance(event.key === 'ArrowDown' ? 1 : -1)
})
// Only the frame toolbar and the position indicator reserve vertical swipes.
// The browser can scroll the page and the embedded site everywhere else.
byId('feature').addEventListener('pointerdown', (event) => {
  touchStart = event.pointerType === 'touch' && event.isPrimary &&
    event.target.closest('.browser-bar, .progress') && !event.target.closest('a')
    ? event : undefined
})
byId('feature').addEventListener('pointercancel', () => { touchStart = undefined })
byId('feature').addEventListener('pointerup', (event) => {
  const start = touchStart
  touchStart = undefined
  if (!start || start.pointerId !== event.pointerId) return
  const dy = event.clientY - start.clientY
  const dx = event.clientX - start.clientX
  if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.5) advance(dy < 0 ? 1 : -1)
})
function rememberScroll() {
  if (view === 'discover' && feedLoaded) session.setItem('webshow-scroll', String(window.scrollY))
}
window.addEventListener('pagehide', rememberScroll)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) rememberScroll()
  else refreshViews()
})
window.addEventListener('storage', (event) => {
  if (event.key === 'webshow-saved' || event.key === null) {
    saved = new Set([...readSaved(), ...[...saved].filter(temporaryEntry)])
    renderFeed()
  }
})
window.addEventListener('focus', refreshViews)
if (!offline) setInterval(() => { if (!document.hidden) refreshViews() }, 2500)
renderFilters()
refreshViews()
