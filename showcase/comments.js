// Public Pages uses GitHub Discussions. The account server has its own moderated threads.
;(() => {
  if (document.querySelector('script[src="/directory.js"]')) return
  const site = document.querySelector('#visit, #open')
  const repo = 'sherlock-miller/webshow'
  const discussions = 'https://github.com/' + repo + '/discussions'
  const community = new URL('community.html', document.currentScript.src)
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'gh-comments'
  button.textContent = '评论'
  site.closest('.options').append(button)
  const dialog = document.createElement('dialog')
  dialog.className = 'gh-thread'
  dialog.setAttribute('aria-label', 'GitHub 评论区')
  document.body.append(dialog)
  function node(tag, label) {
    const el = document.createElement(tag)
    el.textContent = label
    return el
  }
  function link(label, url) {
    return Object.assign(node('a', label), {href: url, target: '_blank', rel: 'noopener noreferrer'})
  }
  function open() {
    if (!site.hasAttribute('href')) return
    const url = site.href
    const term = 'Webshow · ' + url
    const title = document.querySelector('#heading, #title').textContent
    const close = node('button','关闭')
    close.onclick = () => dialog.close()
    const search = new URLSearchParams({discussions_q: 'in:title "' + url + '"'})
    const create = new URLSearchParams({category:'general', title:term, body:'作品：' + url + '\n\n'})
    dialog.replaceChildren(close, node('h2','评论区'), node('h3',title), node('small',url),
      node('p','使用 GitHub 账号发言，无需注册 Webshow。评论和用户名将公开显示。'),
      link('查看讨论与回复 ↗', discussions + '?' + search),
      link('发起讨论 ↗', discussions + '/new?' + create))
    const owner = new URL(url).hostname.match(/^([a-z0-9][a-z0-9-]{0,38})\.github\.io$/i)
    if (owner) dialog.append(link('查看托管账号 @' + owner[1] + ' ↗',community.href + '?user=' + owner[1]))

    if (location.protocol === 'file:') {
      dialog.append(node('p','离线预览请通过上面的链接参与讨论。'))
    } else {
      const src = new URL(community)
      const entry = site.id === 'visit' ? current : featured
      if (site.id === 'visit') src.searchParams.set('pick',current.id)
      else src.searchParams.set('site',featured.host)
      // The parent already holds the verified entry. Handing it over keeps the
      // embedded page from downloading the whole catalogue for a single row.
      const checked = entry?.checked || entry?.date
      if (title && checked) {
        src.searchParams.set('url',url)
        src.searchParams.set('title',title)
        src.searchParams.set('checked',checked)
      }
      const frame = Object.assign(document.createElement('iframe'), {
        title:'站内评论 · ' + title, src:src.href, className:'thread-frame'
      })
      dialog.insertBefore(frame,dialog.querySelector('a'))
    }
    dialog.showModal()
    dialog.scrollTop = 0
  }
  button.onclick = open
  dialog.onclose = () => dialog.replaceChildren()
  dialog.addEventListener('keydown',event=>event.stopPropagation())
})()
