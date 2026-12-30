import {
  state,
  button,
  el,
  field,
  form,
  hint,
  row,
  group,
  link,
  modal,
  close,
  copyBox,
  text,
  toast,
  request,
  time,
  actionPath,
  viewOf,
  icon,
} from './ui.js'
import { submissionChoices } from './choices.js'
import { showWork } from './discovery.js'
import { askClaim } from './community.js'

const labels = {
  active: '已收录',
  pending: '待审核',
  changes: '待修改',
  paused: '已暂停',
  withdrawn: '已撤回',
}

export function heading(title, subtitle, action = null) {
  return el('div', 'intro', el('div', '', el('h1', '', title), hint(subtitle)), action)
}

export function entry(item) {
  const title = row(el('h3', '', item.name), el('span', 'tag ' + item.status, labels[item.status]))
  if (item.verifiedUntil > Date.now()) title.append(el('span', 'tag active', '作者已认领'))
  const panel = el(
    'article',
    'panel',
    title,
    hint(
      [item.author, item.type, item.language, item.device, '第 ' + item.revision + ' 版', time(item.updated)].join(' · ')
    ),
    text(item.description),
    link(item.url, item.url)
  )
  if (item.reason) panel.append(el('p', 'error', item.reason))
  if (item.history[0]?.release)
    panel.append(text('发布 ' + item.history[0].release + ' · ' + item.history[0].note))
  return panel
}

export function historyList(item) {
  const list = el('details', '', el('summary', '', '处理记录'))
  for (const e of item.history) {
    list.append(
      el(
        'div',
        'notice',
        text('第 ' + e.rev + ' 版 · ' + e.action + (e.release ? ' · ' + e.release : '')),
        hint(time(e.at)),
        e.note ? text(e.note) : null
      )
    )
  }
  return list
}

export function renderStudio(items, refresh) {
  function visitDetails(item) {
    const sum = (offset) => item.daily.slice(offset, offset + 7).reduce((n, v) => n + v, 0)
    const max = Math.max(1, ...item.daily)
    const trend = group()
    for (const [i, count] of item.daily.entries()) {
      const day = new Date((item.today - i) * 86400000).toISOString().slice(0, 10)
      const bar = el('meter')
      bar.min = 0
      bar.max = max
      bar.value = count
      bar.setAttribute('aria-hidden', 'true')
      trend.append(el('div', 'daily', el('time', '', day), bar, el('span', '', String(count))))
    }
    modal(
      '原站打开记录',
      text(item.name),
      text('近 7 天 ' + sum(0) + ' 次　前 7 天 ' + sum(7) + ' 次'),
      hint('按 UTC 日期汇总最近 30 天点击，今天尚未结束。可能含重复点击或漏记，实际到访请以原站统计为准。'),
      trend
    )
  }
  function create(item) {
    const value = item || {}
    const props = (name, max, placeholder) => ({ max, placeholder, value: value[name] })
    const choices = (name) => ({ choices: submissionChoices[name], value: value[name] })
    const roles = ['我来推荐', '我是作者']
    const fields = item
      ? [link(item.url, item.url), hint('修订将暂停当前推荐，待新版本通过后恢复。')]
      : [
          field('原站地址', 'url', { type: 'url', max: 2048, placeholder: 'https://…' }),
          field('投稿身份', 'role', { choices: roles }),
        ]
    fields.push(
      el(
        'div',
        'pair',
        field('作品名称', 'name', props('name', 60)),
        field('作者署名', 'author', props('author', 40))
      ),
      field('推荐理由', 'description', {
        ...props('description', 240, '这个网站适合谁？读者打开后可以做什么？'),
        type: 'textarea',
      }),
      el(
        'div',
        'pair',
        field('作品类型', 'type', choices('type')),
        field('原站语言', 'language', choices('language')),
        field('适用设备', 'device', choices('device')),
        field('登录要求', 'login', choices('login'))
      ),
      field('核心操作', 'task', props('task', 160, '请写下可以实际复核的步骤。')),
      field('预期结果', 'expected', props('expected', 160, '完成操作后会看到什么？')),
      field('以上信息可公开分享，不含私人链接或访问凭据。', 'consent', { type: 'checkbox' })
    )
    const preview = el('details', '', el('summary', '', '查看卡片预览'), group())
    const node = form([...fields, preview], '提交审核', async (body) => {
      if (item) await request(actionPath(item, 'edit'), { ...viewOf(item), ...body })
      else await request('/api/studio', { ...body, role: body.role === roles[1] ? 'author' : 'reader' })
      close()
      toast('已提交，审核结果会发送到站内通知。')
      await refresh()
    })
    node.oninput = () => {
      const v = Object.fromEntries(new FormData(node))
      preview.lastChild.replaceChildren(
        hint([v.type, v.language, v.device, v.login].join(' · ')),
        el('h3', '', v.name || '作品名称'),
        hint(v.author || '作者署名'),
        text(v.description || '推荐理由'),
        text([v.task, v.expected].join(' '))
      )
    }
    node.oninput()
    modal(item ? '修订作品' : '推荐一个网站', node)
  }

  function withdraw(item) {
    modal(
      '撤回投稿',
      text('《' + item.name + '》将停止分发，认领与发布凭据会失效。可在投稿记录中修订重投。'),
      button(
        '确认撤回',
        async () => {
          await request(actionPath(item, 'withdraw'), viewOf(item))
          close()
          toast('已经撤回。')
          await refresh()
        },
        'danger'
      )
    )
  }

  function release(item) {
    modal(
      '通知更新',
      hint('每个发布版本只处理一次。提交后暂停推荐，待复查通过再恢复。'),
      form(
        [
          field('发布版本', 'release', { max: 48, placeholder: '如 v1.2.0' }),
          field('更新说明', 'note', { type: 'textarea' }),
        ],
        '送交复查',
        async (body) => {
          const { duplicate } = await request(actionPath(item, 'release'), { ...viewOf(item), ...body })
          close()
          toast(duplicate ? '已处理过此版本。' : '已通知复审。')
          await refresh()
        }
      )
    )
  }

  function hooks(item) {
    const issue = async (enable) => {
      const { key } = await request(actionPath(item, 'hook'), { ...viewOf(item), enable })
      if (key) {
        modal(
          '保存发布凭据',
          text(
            '仅显示一次，请存入 CI 密钥库。向下方地址发送 POST，需有 Bearer 授权头和 JSON 格式的 release、note 字段。'
          ),
          hint('接口地址'),
          copyBox(state.origin + '/api/hooks/' + item.id),
          hint('发布凭据'),
          copyBox(key),
          hint('有效至 ' + time(item.verifiedUntil) + '，只用于这件作品。')
        )
      } else {
        close()
        toast('已停用发布凭据。')
      }
      await refresh()
    }
    const active = item.hookUntil > Date.now()
    const actions = row()
    if (['active', 'paused'].includes(item.status))
      actions.append(button(active ? '轮换凭据' : '生成凭据', () => issue(true), 'primary'))
    if (active) actions.append(button('停用凭据', () => issue(false), 'danger'))
    modal(
      '自动发布通知',
      text('用于在部署完成后自动提交复审。新凭据生成时旧凭据立即失效。'),
      hint(active ? '凭据有效至 ' + time(item.hookUntil) : '当前没有可用凭据。'),
      actions
    )
  }

  const add = button('新建投稿', () => create(), 'primary')
  add.prepend(icon('plus'))
  const list = group()
  if (!items.length)
    list.append(
      el(
        'div',
        'panel',
        el('h2', '', '分享一个值得访问的页面'),
        text('你可以推荐他人制作的作品，也可以提交自己的网站。请提供署名和读者能完成的具体任务。'),
        hint('审核通过后，作者可通过原站目录验证维护权，后续可提交版本更新。')
      )
    )
  for (const item of items) {
    const card = entry(item)
    const actions = row()
    card.append(
      row(
        hint('近 30 天打开 ' + item.opens + ' 次 · 当前收藏 ' + item.saves + ' 人'),
        button('按日查看', () => visitDetails(item), 'link')
      )
    )
    if (item.status === 'active') actions.append(button('查看作品', () => showWork(item.id), 'primary'))
    if (item.status !== 'pending') actions.append(button('修订重投', () => create(item)))
    if (['active', 'paused'].includes(item.status)) {
      const verified = item.verifiedUntil > Date.now()
      actions.append(button(verified ? '续期认领' : '认领作品', () => askClaim(item, refresh)))
      if (verified) actions.append(button('自动发布通知', () => hooks(item)))
    } else if (item.hookUntil > Date.now()) {
      actions.append(button('自动发布通知', () => hooks(item)))
    }
    if (item.verifiedUntil > Date.now() && ['active', 'changes', 'paused'].includes(item.status)) {
      actions.append(button('通知更新', () => release(item)))
    }
    if (item.status !== 'withdrawn') actions.append(button('撤回', () => withdraw(item), 'link'))
    if (item.checked) card.append(hint('上次巡检　' + time(item.checked) + ' · ' + item.result))
    card.append(actions, historyList(item))
    list.append(card)
  }
  return [
    heading(
      '我的投稿',
      '只展示你提交或认领的作品。人工审核通过后才会推荐。',
      row(button('刷新记录', refresh), add)
    ),
    list,
  ]
}
