const byId = (id) => document.getElementById(id)
const labels = { pending: '等待首检', active: '推荐中', paused: '已暂停', ready: '复检通过 · 待恢复' }
const filters = ['全部', '科研演示', '课程笔记', '实用工具', '互动创意', '收藏']
let sites = []
let selection = sessionStorage.getItem('webshow-current') || ''
let saved = new Set(JSON.parse(localStorage.getItem('webshow-saved') || '[]'))
let filter = '全部'
let auditOpen = false
let actionPending = false
let feedRequest = 0
let auditRequest = 0
let touchStart

function element(tag, css, text) {
  const node = document.createElement(tag)
  if (css) node.className = css
  if (text) node.textContent = text
  return node
}

function results() {
  const query = byId('search').value.trim().toLowerCase()
  return sites.filter((site) => {
    const matchesFilter = filter === '全部' || filter === site.type || (filter === '收藏' && saved.has(site.id))
    return matchesFilter && [site.name, site.author, site.type, site.description, site.url]
      .some((value) => value.toLowerCase().includes(query))
  })
}

function select(id) {
  selection = id
  sessionStorage.setItem('webshow-current', id)
  renderFeed()
}

function advance(offset) {
  const visible = results()
  if (!visible.length) return
  const index = visible.findIndex(({ id }) => id === selection)
  select(visible[(index + offset + visible.length) % visible.length].id)
}

function renderFeed() {
  const visible = results()
  const site = visible.find(({ id }) => id === selection) ?? visible[0]
  byId('feature').hidden = !site
  byId('empty').hidden = Boolean(site)
  byId('browse').hidden = visible.length < 2
  const wrapper = byId('frame-wrap')
  if (!site) {
    wrapper.replaceChildren()
    delete wrapper.dataset.site
    byId('empty').textContent = sites.length ? '没有符合条件的作品。' : '暂无可推荐作品，请稍后重试或查看巡检台。'
    return
  }
  selection = site.id
  sessionStorage.setItem('webshow-current', site.id)
  const previewKey = `${site.id}:${site.version}`
  if (wrapper.dataset.site !== previewKey) {
    const iframe = element('iframe')
    iframe.title = `${site.name} · 原站预览`
    iframe.setAttribute('sandbox', 'allow-scripts')
    iframe.src = site.url
    wrapper.replaceChildren(iframe)
    wrapper.dataset.site = previewKey
  }
  byId('address').textContent = new URL(site.url).host + '/' + site.id
  byId('category').textContent = site.type
  byId('work-name').textContent = site.name
  byId('author').textContent = site.author
  byId('description').textContent = site.description
  byId('task').textContent = site.task
  byId('open-site').href = byId('preview-link').href = site.url
  byId('position').textContent = `${visible.indexOf(site) + 1} / ${visible.length}`
  byId('prev').disabled = byId('next').disabled = visible.length < 2
  byId('save').ariaPressed = String(saved.has(site.id))
  byId('save').textContent = saved.has(site.id) ? '已收藏' : '收藏'
  byId('tiles').replaceChildren(...visible.filter(({ id }) => id !== site.id).map((item) => {
    const tile = element('button', 'tile')
    const art = element('span', `tile-art ${item.theme}`)
    art.setAttribute('aria-hidden', 'true')
    const copy = element('span', 'tile-copy')
    copy.append(element('small', '', item.type), element('strong', '', item.name))
    tile.append(art, copy, element('span', 'tile-arrow', '↗'))
    tile.onclick = () => select(item.id)
    return tile
  }))
}

async function fetchJSON(path, method = 'GET') {
  const response = await fetch(path, { method })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

async function refreshFeed() {
  const request = ++feedRequest
  const data = await fetchJSON('/api/feed')
  if (request !== feedRequest) return
  if (JSON.stringify(sites) === JSON.stringify(data.sites) && byId('empty').textContent !== '正在加载作品…') return
  sites = data.sites
  renderFeed()
}

function renderAudit({ sites: audited, events, interval, running }) {
  const demo = audited.find(({ id }) => id === 'orbit')
  byId('demo-version').textContent = `原站 v${demo.revision} · ${demo.broken ? '滑块故障' : '功能正常'}`
  byId('break').disabled = actionPending || Boolean(demo.broken)
  byId('fix').disabled = actionPending || !demo.broken
  byId('restore').disabled = actionPending || demo.status !== 'ready'
  byId('scan').disabled = actionPending || running
  byId('audit-status').textContent = running ? '正在使用浏览器检查原站…'
    : interval ? `自动巡检间隔 ${interval / 1000} 秒` : '仅手动巡检'
  byId('health').replaceChildren(...audited.map((site) => {
    const row = element('div', 'health-row')
    const head = element('div', 'health-heading')
    head.append(element('strong', '', site.name), element('span', `status ${site.status}`, labels[site.status]))
    let detail = site.checked_at ? `已查 v${site.checked_revision} · ${localTime(site.checked_at)}` : '等待浏览器检查'
    if (site.checked_revision !== site.revision) detail += ` · 当前 v${site.revision}`
    row.append(head, element('small', '', site.reason ?? detail))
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
  actionPending = true
  for (const id of ['scan', 'break', 'fix', 'restore']) byId(id).disabled = true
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
  await Promise.all([refreshFeed(), auditOpen && refreshAudit()])
}

function refreshViews() {
  void refresh().catch(() => {
    if (auditOpen) byId('audit-status').textContent = '无法连接本地巡检服务。'
    else if (!sites.length) byId('empty').textContent = '无法连接本地发现服务。'
  })
}

function openTab(showAudit) {
  auditOpen = showAudit
  byId('audit').hidden = !showAudit
  byId('discover').hidden = showAudit
  for (const [id, selected] of [['audit-tab', showAudit], ['discover-tab', !showAudit]]) {
    byId(id).classList.toggle('selected', selected)
    byId(id).ariaPressed = String(selected)
  }
  refreshViews()
}

function renderFilters() {
  byId('filters').replaceChildren(...filters.map((name) => {
    const option = element('button', name === filter ? 'filter selected' : 'filter', name)
    option.ariaPressed = String(name === filter)
    option.onclick = () => {
      filter = name
      renderFilters()
      byId('filters').querySelector('[aria-pressed=true]').focus()
      renderFeed()
    }
    return option
  }))
}

byId('discover-tab').onclick = () => openTab(false)
byId('audit-tab').onclick = () => openTab(true)
byId('prev').onclick = () => advance(-1)
byId('next').onclick = () => advance(1)
byId('search').oninput = renderFeed
byId('save').onclick = () => {
  if (saved.has(selection)) saved.delete(selection)
  else saved.add(selection)
  localStorage.setItem('webshow-saved', JSON.stringify([...saved]))
  renderFeed()
}
byId('scan').onclick = () => perform('/api/audit/scan', '正在使用浏览器检查原站…')
byId('break').onclick = () => perform('/api/demo/orbit/break', '正在发布故障版本…')
byId('fix').onclick = () => perform('/api/demo/orbit/fix', '正在发布修复版本…')
byId('restore').onclick = () => perform('/api/audit/orbit/restore', '正在恢复推荐…')

document.addEventListener('keydown', (event) => {
  if (auditOpen || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, button, a')) return
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  advance(event.key === 'ArrowDown' ? 1 : -1)
})
byId('feature').addEventListener('touchstart', ({ touches }) => {
  touchStart = touches.length === 1 ? touches[0].clientY : undefined
}, { passive: true })
byId('feature').addEventListener('touchend', ({ changedTouches }) => {
  if (touchStart === undefined) return
  const distance = changedTouches[0].clientY - touchStart
  if (Math.abs(distance) > 72) advance(distance < 0 ? 1 : -1)
  touchStart = undefined
})
window.addEventListener('focus', refreshViews)
setInterval(refreshViews, 2500)
renderFilters()
refreshViews()
