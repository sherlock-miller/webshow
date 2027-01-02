import { $, state, canReview, button, el, hint, request, toast, close, link, row } from './ui.js'
import { discuss } from './community.js'
import { bindAccount, paintUser, login } from './account.js'
import { display, setupDiscovery, showWork } from './discovery.js'
import { renderStudio, heading } from './studio.js'
import { renderReview, renderAdmin } from './review.js'
import { renderCircle, setupCircle, finishGithub } from './circle.js'

const views = { circle: renderCircle, studio: renderStudio, review: renderReview, manage: renderAdmin }
const flowHome = '/showcase/library/index.html#flow=1'
const isBareHome = () => location.pathname === '/' && !location.search && !location.hash
let callback
if (location.pathname === '/github/callback') {
  callback = new URLSearchParams(location.search)
  history.replaceState(null, '', '/#circle')
} else if (location.pathname === '/' && location.search && !location.hash) {
  history.replaceState(null, '', '/' + location.search + '#discover')
}
let sequence = 0,
  last,
  loggedIn,
  first = true,
  disconnected = false,
  lastAreaData
async function refresh(quiet = false) {
  if (isBareHome()) {
    location.replace(flowHome)
    return
  }
  if (state.savingRecovery) return
  const key = ++sequence
  const tab = location.hash.slice(1) || 'discover'
  const thread = tab.startsWith('comments/')
  const area = thread || Object.hasOwn(views, tab)
  const root = $('workspace')
  const changed = last !== tab
  if (changed) {
    close()
    root.replaceChildren(hint('正在加载…'))
    $('discover-page').hidden = area
    root.hidden = !area
    for (const a of document.querySelectorAll('nav a')) {
      if (a.hash === '#' + tab) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    }
    if (last) window.scrollTo(0, 0)
    last = tab
    lastAreaData = undefined
  }
  try {
    const [session, feed] = await Promise.all([request('/api/session'), request('/api/feed')])
    if (key !== sequence || state.savingRecovery) return
    if (!first && loggedIn !== session.user?.csrf) {
      location.reload()
      return
    }
    loggedIn = session.user?.csrf
    first = false
    Object.assign(state, session, feed)
    paintUser()
    $('review-link').hidden = !canReview()
    $('manage-link').hidden = state.user?.role !== 'admin'
    if (disconnected) {
      toast('连接已恢复。')
      disconnected = false
    }
    if (!area) {
      display(tab === 'saved')
      if (changed && tab === 'discussion' && !$('feature').hidden) $('discuss').click()
      return
    }
    if (thread) {
      const directory = await request('/api/directory?site=' + tab.slice('comments/'.length))
      if (key !== sequence) return
      const site = state.sites.find((s) => s.id === directory.id) || directory
      const editing = () => quiet && !changed && root.querySelector('.thread')?.dataset.id === site.id &&
        ($('dialog').open || root.querySelector('textarea')?.value || root.contains(document.activeElement))
      if (editing()) return
      const panel = el('section', 'panel thread', hint('站点评论'), el('h1', '', site.name),
        row(link('打开原站', site.url), el('span', 'muted', new URL(site.url).host)))
      panel.dataset.id = site.id
      if (site.creator) panel.append(button('查看作者和作品', () => showWork(site.id)))
      await discuss(site, () => refresh(), panel)
      if (key === sequence && !editing()) root.replaceChildren(panel)
      return
    }
    if (!state.user) {
      if (callback) {
        const params = callback
        callback = null
        await finishGithub(params)
      }
      root.replaceChildren(
        heading('登录后再继续', tab === 'circle' ? '登录后可以找同学、互相关注，查看朋友的作品。' : '登录后可以投稿、评论和查看处理结果。'),
        el(
          'div',
          'row',
          button('登录', () => login(), 'primary'),
          button('邀请码注册', () => login('register'))
        )
      )
      return
    }
    if ((tab === 'review' && !canReview()) || (tab === 'manage' && state.user.role !== 'admin')) {
      root.replaceChildren(hint('当前账号没有此权限。'))
      return
    }
    if (quiet && !changed && $('dialog').open) return
    const data = tab === 'circle' ? state.circle : await request('/api/' + tab)
    if (key !== sequence || state.savingRecovery) return
    const encoded = JSON.stringify(tab === 'circle' ? [data, state.sites] : data)
    if (quiet && encoded === lastAreaData) return
    lastAreaData = encoded
    root.replaceChildren(...views[tab](tab === 'studio' ? data.items : data, () => refresh()))
    if (callback) {
      const params = callback
      callback = null
      await finishGithub(params)
    }
  } catch (err) {
    if (key !== sequence || state.savingRecovery) return
    if (thread && [404, 409].includes(err.status)) {
      root.replaceChildren(hint(err.message),
        Object.assign(el('a', 'link', '返回网站库'), { href: '/showcase/library/index.html' }))
      return
    }
    disconnected = true
    lastAreaData = undefined
    const retry = button('重新连接', () => refresh())
    if (area) root.replaceChildren(hint(err.message), retry)
    else {
      $('loading').hidden = false
      $('loading').replaceChildren(hint(err.message), retry)
      $('feature').hidden = true
      $('browse').hidden = true
      $('frame').replaceChildren()
      delete $('frame').dataset.key
    }
    toast(err.message)
  }
}
setupDiscovery(() => refresh())
setupCircle(() => refresh())
bindAccount(showWork)
document.querySelector('.brand')?.addEventListener('click', (event) => {
  event.preventDefault()
  location.assign(flowHome)
})
window.addEventListener('hashchange', () => refresh())
window.addEventListener('pageshow', (event) => {
  if (event.persisted) void refresh()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refresh(true)
})
window.addEventListener('storage', (event) => {
  if (event.key?.startsWith('webshow/live/')) void refresh(true)
})
setInterval(() => {
  if (!document.hidden && !$('dialog').open) void refresh(true)
}, 30000)
void refresh()
