// Public Pages uses GitHub Discussions. The account server has its own moderated threads.
;(() => {
  if (document.querySelector('script[src="/directory.js"]')) return
  const site = document.querySelector('#visit, #open')
  const repo = 'sherlock-miller/webshow'
  const discussions = 'https://github.com/' + repo + '/discussions'
  const enabled = false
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
    if (!enabled) dialog.append(node('p','先查看已有讨论。还没有人评论时，点击「发起讨论」，保留预填标题，写下你的体验。'))
    dialog.showModal()
    if (!enabled) return
    const box = document.createElement('div')
    box.className = 'giscus'
    const widget = document.createElement('script')
    widget.src = 'https://giscus.app/client.js'
    widget.crossOrigin = 'anonymous'
    for (const [key,value] of Object.entries({repo, 'repo-id':'R_kgDOWR9BUQ', category:'General',
      'category-id':'DIC_kwDOWR9BUc4DOkF9', mapping:'specific', term, strict:'0',
      'reactions-enabled':'1', 'input-position':'top', theme:'dark', lang:'zh-CN'}))
      widget.setAttribute('data-'+key, value)
    widget.onerror = () => box.append(node('p','评论加载失败，可点击上方链接在 GitHub 参与。'))
    dialog.append(box,widget)
  }
  button.onclick = open
  dialog.onclose = () => dialog.replaceChildren()
  if (enabled && new URLSearchParams(location.search).has('giscus')) open()
})()
