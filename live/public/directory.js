// Loaded only on the copy served by the account service.
;(() => {
  window.webshowShareBase = location.origin + (location.pathname.startsWith('/showcase/library/') ? '/showcase/library/' : '/showcase/')
  const original = document.querySelector('#open, #visit')
  const options = original.closest('.options')
  const comments = document.createElement('button')
  comments.id = 'comments'
  comments.type = 'button'
  comments.textContent = '评论'
  comments.onclick = () => {
    if (original.hasAttribute('href'))
      location.assign('/#comments/' + encodeURIComponent(original.href))
  }
  options.append(comments)
  const home = document.querySelector('.brand')
  home.href = '/'

  const accountNav = document.querySelector('[data-account-nav]')
  if (accountNav && !accountNav.childElementCount) {
    for (const [label, href] of [
      ['发现', '/#discover'],
      ['收藏', '/#saved'],
      ['投稿', '/#studio'],
      ['发现页账号', '/#discover'],
    ]) {
      const link = document.createElement('a')
      link.href = href
      link.textContent = label
      accountNav.append(link)
    }
  }
  const headerNav = document.querySelector('header nav')
  if (headerNav && !headerNav.querySelector('a[href="/#discover"]')) {
    const discover = document.createElement('a')
    discover.href = '/#discover'
    discover.textContent = '发现'
    const friendsLink = headerNav.querySelector('a[href="/#circle"]')
    if (friendsLink) headerNav.insertBefore(discover, friendsLink)
    else headerNav.append(discover)
  }

  const saveBtn = document.querySelector('#save, #bookmark')
  if (!saveBtn) return

  const library = saveBtn.id === 'bookmark'
  const feedUrls = new Map()
  let session, busy = false
  const keyFor = url => new URL(url).hostname.replace(/^www\./, '')

  // The two deferred public scripts own the in-memory saved set and filters.
  // Never write account data into the visitor's localStorage.
  function syncButtons() {
    if (!session?.user?.csrf) return
    const urls = new Set(session.savedDirectory.map(entry => entry.url))
    for (const id of session.saves) if (feedUrls.has(id)) urls.add(feedUrls.get(id))
    saved.clear()
    if (library) {
      for (const url of urls) {
        const key = keyFor(url)
        const site = byHost.get(key)
        if (site && new URL(site.url).href === url) saved.add(key)
      }
      if (onlySaved) filter(featured, page, false)
      for (const star of document.querySelectorAll('#grid .star')) {
        const site = byHost.get(star.dataset.host)
        if (site) mark(star, site)
      }
    } else {
      for (const pick of picks) if (urls.has(new URL(pick.url).href)) saved.add(pick.id)
      if (group === '收藏') filter(group, current, false)
    }
    const marked = original.hasAttribute('href') && urls.has(original.href)
    saveBtn.textContent = marked ? '已收藏' : '收藏'
    saveBtn.setAttribute('aria-pressed', String(marked))
  }

  async function json(path, options) {
    const res = await fetch(path, { signal: AbortSignal.timeout(15000), ...options })
    const data = await res.json()
    if (!res.ok || data.error) throw new Error(data.error || '操作失败，请稍后重试。')
    return data
  }

  async function loadSession() {
    const data = await json('/api/session').catch(() => null)
    if (!data?.user?.csrf) return
    if (data.saves.some(id => !id.startsWith('dir-'))) {
      const feed = await json('/api/feed').catch(() => null)
      for (const site of feed?.sites || []) feedUrls.set(site.id, site.url)
    }
    session = data
    syncButtons()
  }
  let pending = true
  const ready = loadSession().finally(() => { pending = false })
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload()
  })
  window.addEventListener('storage', event => {
    if (library && event.key === 'webshow-library-saves-v1') syncButtons()
  })

  let replay
  document.addEventListener('click', async event => {
    const target = event.target.closest('#save, #bookmark, #grid .star')
    if (!target || target === replay || (!pending && !session)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (busy) return
    const site = target === saveBtn ? null : byHost.get(target.dataset.host)
    const url = site ? new URL(site.url).href : original.getAttribute('href') && original.href
    if (!url) return
    busy = true
    try {
      await ready
      if (!session) {
        replay = target
        if (site || original.href === url) target.click()
        return
      }
      const entry = await json('/api/directory?site=' + encodeURIComponent(url))
      const on = !session.saves.includes(entry.id)
      const result = await json('/api/works/' + encodeURIComponent(entry.id) + '/save', {
        method: 'POST',
        headers: {
          'X-Webshow': '1',
          'X-Webshow-Csrf': session.user.csrf,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ on }),
      })
      feedUrls.set(entry.id, url)
      session.saves = result.saves
      session.savedDirectory = result.savedDirectory
      syncButtons()
      notify(on ? '已收藏到账号' : '已取消账号收藏')
    } catch (error) {
      notify(error.message || '收藏同步失败，请刷新重试。')
    } finally {
      busy = false
      replay = null
    }
  }, true)
})()
