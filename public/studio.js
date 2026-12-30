// No imports here. The same function is included in the standalone HTML export.
export function setupStudio({ request, element, offline, refreshFeed, showEntry, openTab }) {
  const el = (id) => document.getElementById(id)
  const form = el('pitch-form')
  const field = (key) => form.elements.namedItem(key)
  const labels = { pending: '待审核', active: '已收录', changes: '待修改', withdrawn: '已撤回' }
  let sample, items, last, editing, sending = false, requestId = 0, appliedId = 0
  let staleEdit = false

  function showStatus(message, error = false) {
    el('studio-status').hidden = !message
    el('studio-status').textContent = message
    el('studio-status').classList.toggle('error', error)
  }

  function preview() {
    let host = ''
    try { host = new URL(field('url').value).hostname } catch { /* The address may still be incomplete. */ }
    el('preview-name').textContent = field('name').value.trim() || host || '你的作品名称'
    el('preview-type').textContent = (field('type').value || '作品类型') + ' · ' + field('language').value
    el('preview-byline').textContent = [field('author').value.trim() || '作者署名', host].filter(Boolean).join(' · ')
    el('preview-description').textContent = field('description').value.trim() || '写下一句推荐理由，这里会显示读者看到的简介。'
  }

  function step(second) {
    el('step-one').hidden = el('step-one').disabled = second
    el('step-two').hidden = el('step-two').disabled = !second
    el('step-title').textContent = second ? '补充作品资料' : '分享链接'
    el('step-number').textContent = second ? '02' : '01'
    el('back-step').hidden = !second
    el('use-sample').hidden = second || Boolean(editing)
    el('send-entry').textContent = second ? '提交审核' : '下一步'
    el('pitch-error').hidden = true
    preview()
  }

  function fill(values) {
    field('language').value = values.language ?? '未标注'
    for (const key of ['url', 'role', 'name', 'author', 'type', 'device', 'login', 'description', 'task', 'expected']) {
      field(key).value = values[key]
    }
    preview()
  }

  function edit(item) {
    editing = item
    staleEdit = false
    el('send-entry').disabled = false
    el('cancel-entry').textContent = '取消'
    form.reset()
    if (editing) fill(editing)
    field('url').readOnly = Boolean(editing)
    for (const radio of field('role')) radio.disabled = Boolean(editing)
    el('editor').hidden = false
    el('records').hidden = el('new-entry').hidden = true
    el('cancel-entry').hidden = !items.length
    showStatus('')
    step(false)
  }

  const dialog = el('studio-dialog')
  const body = el('dialog-body')
  const confirm = el('confirm-action')
  for (const close of dialog.querySelectorAll('.close-studio')) close.onclick = () => dialog.close()
  dialog.oncancel = (event) => {
    if (dialog.ariaBusy === 'true') event.preventDefault()
  }

  function lockDialog(busy, stale = false) {
    dialog.ariaBusy = String(busy)
    for (const close of dialog.querySelectorAll('.close-studio')) close.disabled = busy
    for (const input of body.querySelectorAll('input, textarea')) input.disabled = busy || stale
    confirm.disabled = busy || stale
  }

  function button(label, onClick, css = 'action') {
    const node = element('button', css, label)
    node.type = 'button'
    node.onclick = onClick
    return node
  }

  function actionDialog(item, title, submitLabel, action, fields, success) {
    el('dialog-title').textContent = title
    el('dialog-error').hidden = true
    confirm.disabled = false
    confirm.textContent = submitLabel
    body.replaceChildren(element('strong', '', item.name + ' · 第 ' + item.revision + ' 版'))
    el('studio-action').onsubmit = async (event) => {
      event.preventDefault()
      if (confirm.disabled) return
      lockDialog(true)
      let stale = false
      try {
        const payload = { revision: item.revision, ...fields() }
        const result = await request('/api/submissions/' + item.id + '/' + action, 'POST', payload)
        const synced = await syncChange(result.item)
        dialog.close()
        let message = result.duplicate ? '这个发布版本已经处理过，无需重复送审。' : success
        if (!synced) message += ' 已保存，请稍后刷新查看。'
        if (!el('audit').hidden) {
          el('review-status').textContent = message
          el('review-status').hidden = false
        } else {
          showStatus(message)
        }
      } catch (error) {
        stale = error.status === 409
        if (stale) await Promise.allSettled([refresh(), refreshFeed()])
        el('dialog-error').textContent = error.message + (stale ? ' 请关闭对话框，重新核对最新记录。' : '')
        el('dialog-error').hidden = false
      } finally {
        lockDialog(false, stale)
      }
    }
    dialog.showModal()
  }

  function sourceLink(item) {
    const demo = item.url === sample.url
    const link = element('a', 'source-link', demo ? '打开演示作品 ↗' : item.url + ' ↗')
    link.href = demo ? sample.preview : item.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    return link
  }

  function review(item) {
    function check(text) {
      const label = element('label', 'review-check')
      const input = element('input')
      input.type = 'checkbox'
      input.onchange = () => { confirm.disabled = !(content.checked && functional.checked) }
      label.append(input, text)
      body.append(label)
      return input
    }
    actionDialog(item, '审核投稿', '通过并收录', 'review',
      () => ({ decision: 'approve', content: content.checked, functional: functional.checked }),
      '审核通过。作品已出现在发现页。')
    body.append(sourceLink(item), element('p', '', [item.author, item.type, item.language ?? '未标注', item.device, item.login].join(' · ')),
      element('p', '', '核心操作　' + item.task), element('p', '', '预期结果　' + item.expected))
    const content = check('已核对内容、署名和授权')
    const functional = check('已完成核心操作并得到预期结果')
    confirm.disabled = true
  }

  function withdraw(item) {
    actionDialog(item, '撤回投稿', '确认撤回', 'withdraw', () => ({}), '已撤回，可修改后重新提交。')
    body.append(element('p', '', '作品会从发现和审核队列中移除。记录和收藏保留，原站不受影响。'))
  }

  function claim(item) {
    actionDialog(item, '认领示例目录', '模拟放置并验证', 'claim', () => item.proof,
      '已完成示例认领。收录后可以发送版本更新通知。')
    body.append(
      element('p', '', '模拟在自己管理的目录内放置验证文件。验证只适用于这个示例页面，不代表你拥有整个域名。'),
      element('small', '', '文件路径'), element('code', '', item.proof.path),
      element('small', '', '文件内容'), element('code', '', item.proof.code),
      element('p', '', '本次演示不会访问、写入或验证任何真实外站。'))
  }

  function input(labelText, placeholder, multiline = false) {
    const label = element('label', '', labelText)
    const field = element(multiline ? 'textarea' : 'input')
    field.placeholder = placeholder
    field.required = true
    field.maxLength = multiline ? 240 : 48
    if (multiline) field.rows = 3
    label.append(field)
    body.append(label)
    return field
  }

  function notify(item) {
    actionDialog(item, '通知更新', '送交复查', 'notify',
      () => ({ release: release.value, note: note.value }), '已提交更新。复查通过前暂停推荐。')
    body.append(element('p', '', '每个发布版本只需提交一次。新版本复查通过前，作品会暂时从推荐中移除。'))
    const release = input('发布版本', '例如 v1.2.0')
    const note = input('更新说明', '改动了什么？需要复查哪一步？', true)
  }

  function sendBack(item) {
    actionDialog(item, '退回修改', '确认退回', 'review',
      () => ({ decision: 'changes', note: note.value }), '已退回，可在投稿记录中查看修改原因。')
    if (item.status === 'active') body.append(element('p', '', '退回后，作品会暂停推荐。'))
    const note = input('修改原因', '写下遇到的问题和建议修改的地方。', true)
  }

  function history(item) {
    const panel = element('details', 'entry-history')
    panel.append(element('summary', '', '处理记录'))
    const list = element('ol')
    for (const event of item.history) {
      const row = element('li')
      const time = new Date(event.time).toLocaleString('zh-CN', { hour12: false })
      row.append(element('span', '', '第 ' + event.revision + ' 版 · ' + event.action),
        element('time', '', time))
      if (event.release) row.append(element('code', '', event.release))
      if (event.note) row.append(element('p', '', event.note))
      list.append(row)
    }
    panel.append(list)
    return panel
  }

  function record(item, isReview = false) {
    const entry = element('article', 'panel submission')
    const heading = element('div', 'submission-head')
    heading.append(element('h3', '', item.name), element('span', 'status ' + item.status, labels[item.status]))
    if (item.claimed) heading.append(element('span', 'status claimed', '已认领示例'))
    const role = item.role === 'author' ? '作者投稿' : '读者推荐'
    entry.append(heading, element('p', 'meta', [role, item.author, new URL(item.url).host, '第 ' + item.revision + ' 版'].join(' · ')),
      element('p', '', item.description))
    if (item.status === 'changes') entry.append(element('p', 'feedback', item.note))
    if (isReview && item.history[0].release) {
      entry.append(element('p', 'release', '版本 ' + item.release + ' · ' + item.history[0].note))
    }
    const actions = element('div', 'row-actions')
    if (isReview) {
      entry.id = 'review-' + item.id
      if (item.status === 'pending') actions.append(button('审核投稿', () => review(item), 'primary'))
      else actions.append(button('查看作品', () => showEntry(item.id), 'primary'), sourceLink(item))
      actions.append(button('退回修改', () => sendBack(item)))
    } else {
      if (item.status === 'pending') actions.append(button('去审核', () => {
        openTab('audit')
        el('review-' + item.id)?.querySelector('button')?.focus()
      }, 'primary'))
      if (item.proof && item.status !== 'withdrawn') actions.append(button('认领示例', () => claim(item)))
      if (item.status === 'active') actions.append(button('查看作品', () => showEntry(item.id), 'primary'))
      if (item.claimed && ['active', 'changes'].includes(item.status)) actions.append(button('通知更新', () => notify(item)))
      if (item.status !== 'pending') actions.append(button('修改并重投', () => edit(item)))
      if (item.status !== 'withdrawn') actions.append(button('撤回', () => withdraw(item)))
    }
    entry.append(actions)
    if (!isReview) entry.append(history(item))
    return entry
  }

  function showQueue() {
    const pending = items.filter((item) => item.status === 'pending')
    const active = items.filter((item) => item.status === 'active')
    el('review-queue').hidden = !(active.length || pending.length)
    el('queue-count').textContent = pending.length + ' 条待处理'
    el('review-list').replaceChildren(...pending.map((item) => record(item, true)))
    el('accepted-entries').hidden = !active.length
    el('accepted-list').replaceChildren(...active.map((item) => record(item, true)))
  }

  function showRecords() {
    el('editor').hidden = true
    el('records').hidden = el('new-entry').hidden = false
    el('submission-list').replaceChildren(...items.map((item) => record(item)))
  }

  async function syncChange(changed) {
    // Don't let an older background read replace a confirmed write.
    appliedId = ++requestId
    last = undefined
    const existing = items.some((item) => item.id === changed.id)
    items = existing ? items.map((item) => item.id === changed.id ? changed : item) : [changed, ...items]
    showQueue()
    if (el('editor').hidden) showRecords()
    const results = await Promise.allSettled([refresh(), refreshFeed(changed)])
    return results.every((result) => result.status === 'fulfilled')
  }

  async function refresh() {
    const id = ++requestId
    const data = await request('/api/submissions')
    if (id < appliedId) return
    appliedId = id
    const value = offline ? JSON.stringify(data) : data
    if (last === value) return
    last = value
    const first = !items
    items = data.items
    sample = data.sample
    showQueue()
    el('cancel-entry').hidden = !items.length
    if (first && !items.length) edit()
    else if (el('editor').hidden) showRecords()
  }

  form.oninput = () => {
    if (!staleEdit) el('pitch-error').hidden = true
    preview()
  }
  el('use-sample').onclick = () => {
    el('pitch-error').hidden = true
    fill(sample)
  }
  el('back-step').onclick = () => step(false)
  el('new-entry').onclick = () => edit()
  el('cancel-entry').onclick = showRecords
  if (offline) el('submission-scope').textContent = '离线体验投稿与审核。资料仅保留在当前页面，刷新后清空。'

  form.onsubmit = async (event) => {
    event.preventDefault()
    if (sending || staleEdit) return
    const firstStep = el('step-two').hidden
    sending = true
    for (const button of form.querySelectorAll('button')) button.disabled = true
    try {
      if (firstStep) {
        const url = field('url').value
        if (!editing) await request('/api/submissions/check', 'POST', { url })
        if (url !== field('url').value) return
        if (!field('description').value.trim()) throw new Error('请填写推荐理由。')
        step(true)
        field('name').focus()
        return
      }
      const body = Object.fromEntries(new FormData(form))
      body.url = field('url').value
      body.role = field('role').value
      body.description = field('description').value
      if (editing) body.revision = editing.revision
      const route = '/api/submissions' + (editing ? '/' + editing.id + '/edit' : '')
      const { item } = await request(route, 'POST', body)
      const synced = await syncChange(item)
      showRecords()
      showStatus(synced ? '已收到投稿。到巡检台核对内容和功能后，就能决定是否收录。' : '已收到投稿，请稍后刷新查看最新记录。')
    } catch (error) {
      if (error.status === 409) {
        if (!editing) step(false)
        await Promise.allSettled([refresh(), refreshFeed()])
        if (editing) {
          staleEdit = true
          el('back-step').hidden = true
          el('cancel-entry').textContent = '查看最新记录'
        }
      }
      el('pitch-error').textContent = error.message + (staleEdit ? ' 请先复制需要保留的文字，再查看最新记录。' : '')
      el('pitch-error').hidden = false
    } finally {
      sending = false
      for (const button of form.querySelectorAll('button')) button.disabled = false
      el('send-entry').disabled = staleEdit
    }
  }
  return { refresh }
}
