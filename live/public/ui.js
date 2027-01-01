export const $ = (id) => document.getElementById(id)
export const state = { user: null, likes: [], saves: [], sites: [], unread: 0 }
export const canReview = () => ['reviewer', 'admin'].includes(state.user?.role)
export const roleName = { member: '会员', reviewer: '审核员', admin: '管理员' }
export const time = (n) => (n ? new Date(n).toLocaleString('zh-CN', { hour12: false }) : '尚无记录')
export const prettyDate = (n) => new Date(n).toLocaleDateString('zh-CN')
export const actionPath = (item, action) => '/api/works/' + item.id + '/' + action
export const viewOf = (item) => ({
  revision: item.revision,
  updated: item.updated,
  status: item.status,
  checked: item.checked,
})

export function el(tag, cls = '', ...children) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  node.append(...children.filter((item) => item != null))
  return node
}
const paths = {
  search: 'M20 20l-5-5M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z',
  shuffle: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 4-2 5-4m4-5c1-2 3-3 5-3h2m-3-3 3 3-3 3',
  arrow: 'M5 19 19 5M6 5h13v13',
  right: 'M4 12h16m-6-6 6 6-6 6',
  prev: 'm14 6-6 6 6 6',
  next: 'm10 6 6 6-6 6',
  plus: 'M12 4v16M4 12h16',
  save: 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
  like: 'M12 20S3 15 3 8.7C3 3.8 9 2 12 6c3-4 9-2.2 9 2.7C21 15 12 20 12 20Z',
  comment: 'M21 11a8.8 8.8 0 0 1-9 8 11 11 0 0 1-4-.8L3 20l1.4-4.8A7.2 7.2 0 0 1 3 11a9 8 0 0 1 18 0Z',
  close: 'm5 5 14 14M5 19 19 5',
  more: 'M5 11.5v1M12 11.5v1M19 11.5v1',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 2 4 0',
  topics: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  user: 'M7.5 7.5a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0ZM3.5 21a8.5 7 0 0 1 17 0',
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('viewBox', '0 0 24 24')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

let noticeTimer
export function toast(text) {
  clearTimeout(noticeTimer)
  $('status').textContent = text
  $('status').hidden = false
  noticeTimer = setTimeout(() => {
    $('status').hidden = true
  }, 4000)
}
export function warn(err) {
  const text = err.message || '操作失败，请稍后再试。'
  if (!$('dialog').open) return toast(text)
  $('error').hidden = false
  $('error').textContent = text
  $('error').scrollIntoView({ block: 'nearest' })
}

export function guard(button, fn) {
  return async (event) => {
    if (button.disabled) return
    button.disabled = true
    $('error').hidden = true
    try {
      await fn(event)
    } catch (err) {
      warn(err)
    } finally {
      button.disabled = false
    }
  }
}

export function button(label, fn, cls = 'outline') {
  const node = el('button', cls, label)
  node.type = 'button'
  node.onclick = guard(node, fn)
  return node
}
export const text = (value) => el('p', '', value)
export const hint = (value) => el('p', 'muted', value)
export const row = (...items) => el('div', 'row', ...items)
export const group = (...items) => el('div', 'stack', ...items)
export function link(label, href) {
  return Object.assign(el('a', 'link', label, icon('arrow')), {
    href,
    target: '_blank',
    rel: 'noopener noreferrer',
  })
}

export function modal(title, ...content) {
  const dialog = $('dialog')
  $('error').hidden = true
  $('modal-title').textContent = title
  $('modal').replaceChildren(...content.filter(item => item != null))
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  $('modal').querySelector('input:not([type=checkbox]), textarea')?.focus({ preventScroll: true })
}

export function close() {
  $('dialog').close()
}
$('close').onclick = close
$('close').append(icon('close'))
$('dialog').addEventListener('close', () => {
  if (!$('dialog').open) $('modal').replaceChildren()
})

export function field(label, name, options = {}) {
  const {
    type = 'text',
    value = '',
    max = 240,
    required = true,
    placeholder = '',
    choices,
    autocomplete = 'off',
    min,
  } = options
  const input = el(choices ? 'select' : type === 'textarea' ? 'textarea' : 'input')
  if (choices) {
    for (const v of choices) input.add(new Option(v, v))
  } else {
    if (type !== 'textarea') input.type = type
    else input.rows = 3
    Object.assign(input, { maxLength: max, autocomplete, placeholder })
    if (min) input.minLength = min
  }
  input.name = name
  input.required = required
  if (type === 'checkbox') input.checked = Boolean(value)
  else input.value = value || choices?.[0] || ''
  return type === 'checkbox' ? el('label', 'check', input, label) : el('label', 'field', label, input)
}

export function form(fields, submit, fn) {
  const confirm = el('button', 'primary', submit)
  confirm.type = 'submit'
  const node = el('form', 'stack', ...fields, confirm)
  const run = guard(confirm, async () => {
    const body = Object.fromEntries(new FormData(node))
    for (const item of node.querySelectorAll('input[type=checkbox]')) body[item.name] = item.checked
    await fn(body, node)
  })
  node.onsubmit = (event) => {
    event.preventDefault()
    void run()
  }
  return node
}

export async function request(path, body, options = {}) {
  const headers = body
    ? {
        'X-Webshow': '1',
        'Content-Type': 'application/json',
        ...(state.user ? { 'X-Webshow-CSRF': state.user.csrf } : {}),
      }
    : {}
  let response
  try {
    response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
      ...options,
    })
  } catch {
    throw new Error('连接中断，请检查网络并刷新记录。')
  }
  const data = await response.json().catch(() => ({ error: '服务暂不可用。' }))
  if (!response.ok) {
    if (response.status === 401 && state.user && !path.startsWith('/api/auth/')) location.reload()
    throw Object.assign(new Error(data.error || '操作未完成。'), { status: response.status })
  }
  if (data.error) throw new Error(data.error)
  return data
}

export function copyBox(content, cls = '') {
  const box = el('code', 'copy ' + cls, content)
  const copy = button('复制', async () => {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(content)
      copy.textContent = '已复制'
    } else {
      const range = new Range()
      range.selectNodeContents(box)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
      copy.textContent = '请复制选中内容'
    }
  })
  return el('div', 'copybox', box, copy)
}
