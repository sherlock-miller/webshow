'use strict'
;(() => {
  const repo = 'sherlock-miller/webshow'
  const origin = 'https://giscus.app'
  const discussion = 'https://github.com/' + repo + '/discussions/7'
  const params = new URLSearchParams(location.search)
  const pick = params.get('pick')
  const host = params.get('site')
  const $ = id => document.getElementById(id)
  const box = document.querySelector('.giscus')
  const valid = login => typeof login === 'string' && /^[a-z0-9][a-z0-9-]{0,38}$/i.test(login)
  const profile = login => 'https://github.com/' + login
  const inFrame = window !== window.top
  const isCircle = !pick && !host
  const canonical = new URL(location.pathname, location.origin)
  if (pick) canonical.searchParams.set('pick',pick)
  else if (host) canonical.searchParams.set('site',host)
  else if (valid(params.get('user'))) canonical.searchParams.set('user',params.get('user'))

  function node(type, text, attrs = {}) {
    const n = document.createElement(type)
    n.textContent = text
    return Object.assign(n, attrs)
  }
  const link = (text, href, className = '') => node('a', text, {
    href, className, rel:'noopener noreferrer', target:'_blank'
  })
  const button = (label, onclick) => node('button', label, { type:'button', onclick })
  const loginUrl = origin + '/api/oauth/authorize?redirect_uri=' + encodeURIComponent(canonical.href)
  const login = () => node('a', '使用 GitHub 登录', { href:loginUrl, className:'login', target:'_top' })
  let viewer = '', generation = 0, tab = '朋友', searchId = 0
  let lists = null
  const listNames = ['朋友', '关注', '粉丝']
  const notice = text => { $('notice').textContent = text }

  async function api(path, type = 'users') {
    const response = await fetch('https://api.github.com/' + type + '/' + path, {
      credentials:'omit', referrerPolicy:'no-referrer', cache:'no-cache', signal:AbortSignal.timeout(15000)
    })
    if (response.status === 404) throw new Error('没有找到该公开账号。')
    if (response.status === 403 || response.status === 429) throw new Error('GitHub 暂时限制了查询次数，请稍后再试。')
    if (!response.ok) throw new Error('GitHub 暂时无法访问。')
    return response.json()
  }
  const message = e => e.message?.startsWith('GitHub') || e.message?.startsWith('没有找到')
    ? e.message : '连接 GitHub 失败，请稍后重试。'

  function relation(id) {
    if (!lists) return ''
    if (lists.朋友.has(id)) return '互相关注'
    if (lists.关注.has(id)) return '已关注'
    if (lists.粉丝.has(id)) return '关注了你'
    return ''
  }
  function website(value) {
    if (!value || typeof value !== 'string') return null
    try {
      const raw = value.trim()
      const url = new URL(raw.includes('://') ? raw : 'https://' + raw)
      return url.protocol === 'https:' && !url.username && !url.password &&
        url.hostname.includes('.') && !url.port ? url : null
    } catch { return null }
  }
  async function findPages(person) {
    if (website(person.blog)) return
    const domain = person.login.toLowerCase() + '.github.io'
    try {
      const repo = await api(person.login + '/' + domain,'repos')
      if (repo.has_pages && repo.owner?.id === person.id && repo.name.toLowerCase() === domain)
        person.blog = 'https://' + domain + '/'
    } catch { /* A public profile need not have a Pages repository. */ }
  }
  function contact(person, detail = false) {
    const {login, id} = person
    const row = node('div','',{className:'contact'})
    const tag = relation(id)
    row.append(node('img','',{width:32,height:32,alt:'',referrerPolicy:'no-referrer',loading:'lazy',
      src:'https://avatars.githubusercontent.com/u/'+id+'?s=64'}),
      link('@' + login, profile(login), 'name'))
    if (tag) row.append(node('small',tag))
    if (detail) {
      const blog = website(person.blog)
      if (blog) row.append(link('个人网站 · ' + blog.hostname + ' ↗', blog.href))
      else row.append(node('small','暂无可用的公开网址'))
    } else {
      row.append(button('看网站',async event => {
        const control = event.currentTarget
        control.disabled = true
        try {
          const current = await api(login)
          if (current.id !== id) throw new Error('GitHub 账号已变化，请刷新。')
          await findPages(current)
          row.replaceWith(contact(current,true))
        } catch (e) { notice(message(e)); control.disabled = false }
      }))
    }
    if (login !== viewer) row.append(link(tag === '关注了你' ? '去回关 ↗' : tag ? '查看主页 ↗' : '去关注 ↗', profile(login)))
    return row
  }

  function draw() {
    if (!lists) return
    $('views').replaceChildren(...listNames.map(name => {
      const b = button(name + ' ' + lists[name].size, () => { tab = name; draw() })
      b.setAttribute('aria-pressed',String(tab === name))
      return b
    }),button('刷新',loadNetwork))
    const people = [...lists[tab].values()]
    $('cards-social').replaceChildren(...people.slice(0,50).map(p=>contact(p)))
    if (!people.length) $('cards-social').append(node('p',tab === '朋友' ? '还没有查到公开互关的朋友。试试搜索同学的账号。' : '暂无可见记录。'))
    let shown = 50
    if (people.length > shown) {
      const more = button('显示更多', () => {
        more.before(...people.slice(shown,shown+50).map(p=>contact(p)))
        shown += 50
        if (shown >= people.length) more.remove()
      })
      $('cards-social').append(more)
    }
  }

  async function loadNetwork() {
    const key = ++generation
    const name = viewer
    let incomplete = false
    async function members(type) {
      const users = new Map()
      for (let page=1;page<=5;page++) {
        const rows = await api(name + '/' + type + '?per_page=100&page=' + page)
        if (key !== generation) break
        for (const p of rows) if (Number.isSafeInteger(p.id) && valid(p.login)) users.set(p.id,p)
        if (rows.length < 100) break
        if (page === 5) incomplete = true
      }
      return users
    }
    notice('正在读取 GitHub 公开关注关系…')
    lists = null
    $('network').hidden = false
    $('views').replaceChildren()
    $('cards-social').replaceChildren()
    try {
      const [outgoing,incoming] = await Promise.all([members('following'),members('followers')])
      if (key !== generation) return
      lists = {朋友:new Map([...outgoing].filter(([id])=>incoming.has(id))),关注:outgoing,粉丝:incoming}
      notice(incomplete ? '仅统计关注和粉丝各前 500 人，互关列表可能不完整。' : '刚在 GitHub 完成关注？稍后点刷新查看最新关系。')
      draw()
      if ($('match').querySelector('.contact')) $('find').requestSubmit()
    } catch (e) {
      if (key !== generation) return
      notice(message(e))
      $('views').replaceChildren(button('重试',loadNetwork))
    }
  }

  function identity(loginName) {
    if (!isCircle || loginName === viewer) return
    viewer = loginName
    generation++
    lists = null
    $('network').hidden = true
    if (!viewer) {
      searchId++
      $('match').replaceChildren()
      $('identity').replaceChildren(login())
      notice('使用 GitHub 登录即可查看朋友，无需另设 Webshow 密码。')
      return
    }
    $('identity').replaceChildren(link('@'+viewer,profile(viewer)),button('退出登录',()=>{
      try {localStorage.removeItem('giscus-session')} catch {}
      location.replace(canonical.href)
    }))
    loadNetwork()
  }

  function initCircle() {
    $('circle').hidden = false
    $('identity').append(login())
    notice('使用 GitHub 登录即可查看朋友，无需另设 Webshow 密码。')
    $('links').append(link('在 GitHub 打开朋友广场 ↗',discussion))
    $('find').onsubmit = async event => {
      event.preventDefault()
      const key = ++searchId
      const name = $('find').querySelector('input').value.trim().replace(/^@/,'')
      const result = $('match')
      if (!valid(name)) return result.replaceChildren(node('p','请输入 GitHub 用户名，例如 octocat。'))
      result.replaceChildren(node('p','查找中…'))
      try {
        const person = await api(name)
        if (key !== searchId) return
        if (!valid(person.login) || !Number.isSafeInteger(person.id) || person.type !== 'User')
          return result.replaceChildren(node('p','请使用个人 GitHub 账号。'))
        await findPages(person)
        if (key !== searchId) return
        result.replaceChildren(contact(person,true))
      } catch (e) {
        if (key === searchId) result.replaceChildren(node('p',message(e)),link('前往 GitHub 查看 ↗',profile(name)))
      }
    }
    if (valid(params.get('user'))) {
      $('find').querySelector('input').value = params.get('user')
      $('find').requestSubmit()
    }
  }

  function widget(config) {
    const script = document.createElement('script')
    script.src = origin + '/client.js'
    script.crossOrigin = 'anonymous'
    for (const [k,v] of Object.entries({
      repo,'repo-id':'R_kgDOWR9BUQ',category:'General','category-id':'DIC_kwDOWR9BUc4DOkF9',
      'reactions-enabled':'1','input-position':'top',theme:'light',lang:'zh-CN',...config
    })) script.setAttribute('data-'+k,v)
    const fail = () => { $('status').textContent = '暂时无法载入评论，请刷新或在 GitHub 上查看。' }
    const wait = setTimeout(fail,20000)
    script.onerror = fail
    window.addEventListener('message', event => {
      const frame = box.querySelector('iframe')
      if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return
      const data = event.data?.giscus
      if (!data) return
      if (data.resizeHeight || data.discussion || data.error?.includes('Discussion not found')) {
        clearTimeout(wait)
        $('status').textContent = ''
      }
      if (data.signOut) identity('')
      if (isCircle && data.discussion?.url === discussion && data.discussion.repository?.nameWithOwner === repo)
        identity(valid(data.viewer?.login) ? data.viewer.login : '')
      if (data.error && !data.error.includes('Discussion not found')) fail()
    })
    document.body.append(script)
  }

  if (isCircle) {
    initCircle()
    widget({mapping:'number',term:'7','emit-metadata':'1'})
  } else {
    if (inFrame) document.documentElement.classList.add('embedded')
    function conversation(entry) {
      const date = entry?.checked
      if (!date || !(Date.now() < Date.parse(date+'T00:00:00+08:00') + 90*86400000)) {
        $('conversation').replaceChildren(node('p','这条收录已过期或不在目录中。'))
        return
      }
      const url = new URL(entry.url)
      const title = entry.title
      document.title = title + ' · Webshow 评论'
      $('heading').textContent = title
      $('about').textContent = '用 GitHub 账号公开评论。'
      $('links').append(link('打开原站 ↗',url.href))
      widget({mapping:'specific',term:'Webshow · ' + url.href,strict:'1'})
    }
    // Only comments.js supplies a snapshot on the same-origin frame element.
    // Never take the destination, title or verification date from the query.
    function handed() {
      const frame = window.frameElement
      if (!frame || location.href !== canonical.href) return null
      try {
        const parent = window.parent.location
        const root = new URL(pick ? './' : './library/',location.href)
        if (parent.origin !== location.origin ||
            (parent.pathname !== root.pathname && parent.pathname !== root.pathname+'index.html')) return null
        const entry = frame.webshowEntry
        if (!entry || entry.page !== location.href || !entry.title || !entry.checked) return null
        const url = new URL(entry.url)
        if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null
        if (!pick && url.hostname.replace(/^www\./,'') !== host) return null
        return entry
      } catch { return null }
    }
    const entry = handed()
    if (entry) conversation(entry)
    else {
      const source = document.createElement('script')
      source.src = pick ? 'picks.js' : 'library/sites.js'
      source.onerror = () => { $('status').textContent = '目录加载失败，请刷新。' }
      source.onload = () => {
        const matches = url => new URL(url).hostname.replace(/^www\./,'') === host
        const row = !pick && webshowSites.find(site=>matches(site[0]))
        const campus = !pick && typeof webshowCampuses !== 'undefined' &&
          webshowCampuses.flatMap(c=>c.sites).find(site=>matches(site.url))
        conversation(pick ? picks.find(p=>p.id === pick) :
          campus || (row && {url:row[0], title:row[1], checked:row[6]}))
      }
      document.head.append(source)
    }
  }
})()
