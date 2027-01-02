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
  roleName,
  request,
  time,
  prettyDate,
  actionPath,
  viewOf,
} from './ui.js'
import { heading, entry, historyList } from './studio.js'
import { submissionChoices } from './choices.js'

let tab = '待审核'
const APPROVE_NOTES = [
  '实测核心操作与预期一致，署名清晰无登录墙',
  '复审确认入口可达，核心交互未变',
  '正文微调不影响核心试玩体验',
]
const REJECT_NOTES = [
  '入口无法访问或返回错误，请修复后重投',
  '原站新增强制登录/付费墙，不符合公开直达要求',
  '核心操作与预期描述不符，请补充具体步骤',
]
function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
function confirmAction(title, scope, label, act) {
  modal(title, text(scope), button(label, act, 'primary'))
}

export function renderReview(data, refresh) {
  async function post(path, body) {
    await request(path, body)
    close()
    toast('处理结果已保存。')
    await refresh()
  }
  function review(item, approve) {
    const fields = [
      link(item.url, item.url),
      hint([item.author, item.language, item.device, item.login].join(' · ')),
      text('操作　' + item.task),
      text('预期　' + item.expected),
    ]
    if (approve)
      fields.push(
        field('已核对内容、署名与授权', 'content', { type: 'checkbox' }),
        field('已实测核心操作，结果符合预期', 'functional', { type: 'checkbox' }),
        field('巡检匹配文字（选填）', 'assertion', {
          max: 100,
          required: false,
          value: item.assertion,
          placeholder: '仅填写原始 HTML 正文中的稳定文字',
        })
      )
    const noteField = field(approve ? '审核依据（投稿人可见）' : '退回或暂停原因', 'note', { type: 'textarea' })
    const noteInput = noteField.querySelector('textarea')
    const quickNotes = el('div', 'quick-notes')
    quickNotes.setAttribute('role', 'group')
    quickNotes.setAttribute('aria-label', '快捷批注模板')
    for (const tpl of approve ? APPROVE_NOTES : REJECT_NOTES) {
      const chip = el('button', 'chip quick-note', tpl)
      chip.type = 'button'
      chip.onclick = () => {
        const current = noteInput.value.trim()
        noteInput.value = current ? current + '；' + tpl : tpl
        noteInput.focus()
      }
      quickNotes.append(chip)
    }
    fields.push(quickNotes, noteField)
    modal(
      (approve ? '审核通过' : '退回处理') + ' · 第 ' + item.revision + ' 版',
      text(item.name),
      text(item.description),
      form(fields, approve ? '通过并收录' : '确认停止推荐', (body) =>
        post(actionPath(item, 'review'), {
          ...viewOf(item),
          ...body,
          decision: approve ? 'approve' : 'changes',
        })
      )
    )
  }

  function reviewCompare(item) {
    const lastApproved = item.history?.find((e) => e.action === '审核通过' || e.action === '复审通过')
    return el(
      'section',
      'review-compare',
      el(
        'div',
        'review-compare-grid',
        el(
          'div',
          'review-compare-col',
          el('h4', '', '上次人工核验'),
          hint('核验时间　' + time(item.reviewed)),
          text('核验依据　' + (lastApproved?.note || '尚无人工依据记录')),
          text('核心操作　' + item.task),
          text('预期结果　' + item.expected)
        ),
        el(
          'div',
          'review-compare-col',
          el('h4', '', '当前巡检信号'),
          hint('巡检时间　' + time(item.checked)),
          text(
            '巡检状态　' +
              (item.result || '尚无巡检记录') +
              (item.failures ? '（连续失败 ' + item.failures + ' 次）' : '')
          ),
          text('约定文字　' + (item.assertion || '仅检查可达性')),
          el(
            'p',
            item.changed ? 'error' : 'muted',
            item.changed ? '正文摘要已变更，请重新实测核心操作' : '正文摘要未见变化'
          )
        )
      ),
      el(
        'div',
        'review-compare-foot',
        copyBox('node scripts/review-diff-brief.mjs'),
        hint('自动巡检与离线差异简报仅供复核参考，不能替代人工实测核心操作。')
      )
    )
  }

  function reviewCard(item) {
    const card = entry(item)
    const actions = row()
    card.append(
      hint('投稿账号　' + (item.submitter || '编辑收录') + ' · 人工核验　' + time(item.reviewed)),
      text('核心操作　' + item.task + '　' + item.expected)
    )
    if (item.checked)
      card.append(
        hint(
          '页面巡检　' +
            time(item.checked) +
            ' · ' +
            item.result +
            (item.failures ? ' · 连续失败 ' + item.failures + ' 次' : '')
        )
      )
    if (item.assertion) card.append(hint('页面匹配文字　' + item.assertion))
    if (item.expiresAt && item.status === 'active') {
      const daysLeft = Math.max(0, Math.ceil((item.expiresAt - Date.now()) / 86400000))
      card.append(hint('复审到期　' + prettyDate(item.expiresAt) + '（剩余 ' + daysLeft + ' 天）'))
    }
    if (item.changed) card.append(el('p', 'error', '页面文字有变化，建议重新核对。'))
    if (item.renewRequested) {
      card.append(el('p', 'notice-inline', '作者已申请续期：' + item.renewRequested.note))
    }
    if (item.status !== 'pending') card.append(reviewCompare(item))
    if (item.self) actions.append(hint('本人投稿，需其他审核员复核。'))
    else {
      if (item.status === 'paused' && item.failures && item.assertion) {
        actions.append(
          button('修正检查条件', () =>
            modal(
              '修正检查条件',
              text(item.name),
              hint('输入页面中新的稳定文字，留空只检查可达性。作品会继续暂停，待复检通过后再人工恢复。'),
              form(
                [
                  field('页面核对文字', 'assertion', { max: 100, required: false, value: item.assertion }),
                  field('修改依据', 'note', { type: 'textarea' }),
                ],
                '保存并等待复检',
                (body) =>
                  post(actionPath(item, 'review'), { ...viewOf(item), ...body, decision: 'assertion' })
              )
            )
          )
        )
      }
      if (!(item.status === 'paused' && item.failures))
        actions.append(
          button(
            item.status === 'pending' ? '审核投稿' : item.status === 'paused' ? '复审恢复' : '重新核对',
            () => review(item, true),
            'primary'
          )
        )
      if (item.status !== 'paused' || item.submitter)
        actions.append(button(item.submitter ? '退回修改' : '暂停推荐', () => review(item, false)))
    }
    if (item.status !== 'pending' && state.checks)
      actions.append(
        button('手动巡检', async () => {
          const result = await request(actionPath(item, 'check'), {})
          toast(result.reason)
          await refresh()
        })
      )
    card.append(actions, historyList(item))
    return card
  }

  function comment(c) {
    const card = el(
      'article',
      'panel',
      el('h3', '', c.title),
      hint(c.name + ' · ' + time(c.at)),
      c.reply ? hint('回复　' + c.reply) : null,
      text(c.body)
    )
    if (c.self) card.append(hint('本人评论，需其他审核员复核。'))
    else
      card.append(
        row(
          button(
            '通过留言',
            () =>
              confirmAction('发布留言', c.body, '确认发布', () =>
                post('/api/review/comment', { id: c.id, approve: true })
              ),
            'primary'
          ),
          button('不予展示', () =>
            modal(
              '不予展示',
              form([field('处理理由', 'note', { type: 'textarea' })], '确认处理', (body) =>
                post('/api/review/comment', { id: c.id, ...body, approve: false })
              )
            )
          )
        )
      )
    return card
  }

  function report(r) {
    const fields = [field('处理结果（反馈人可见）', 'note', { type: 'textarea' })]
    if (r.status === 'active' && !r.self)
      fields.unshift(field('同时隐藏该评论', 'hide', { type: 'checkbox', required: false }))
    return el(
      'article',
      'panel',
      el('h3', '', r.title),
      hint(time(r.at)),
      link(r.url, r.url),
      r.comment
        ? text('被举报的评论　' + (r.body || '已删除'))
        : hint('如需停止分发，请在作品列表退回或暂停。'),
      text('反馈　' + r.note),
      r.self
        ? hint('涉及本人，需其他审核员处理。')
        : button('处理反馈', () =>
            modal(
              '处理反馈',
              text(r.note),
              form(fields, '确认处理', (body) => post('/api/review/report', { ...body, id: r.id }))
            )
          )
    )
  }

  function claim(c) {
    const action = (approve) =>
      post('/api/review/claim', { work: c.work, user: c.user, approve, proved: c.proved })
    return el(
      'article',
      'panel',
      el('h3', '', c.title),
      link(c.url, c.url),
      text(c.name + ' 已完成目录验证。请复核署名与授权，确认是否交由该账号维护。'),
      hint('有效至 ' + time(c.expires)),
      c.user === state.user.id
        ? hint('本人申请不能自审。')
        : row(
            button(
              '确认维护权',
              () => confirmAction('移交维护权', c.title + ' → ' + c.name, '确认移交', () => action(true)),
              'primary'
            ),
            button('拒绝申请', () => confirmAction('拒绝申请', c.name, '确认拒绝', () => action(false)))
          )
    )
  }

  function nomination(item) {
    const domain = domainOf(item.url)
    const defaultAuthor = domain.length > 40 ? domain.slice(0, 39) + '…' : domain
    const card = el(
      'article',
      'panel',
      el('h3', '', item.title || domain),
      hint(
        '投递时间　' +
          time(item.submittedAt) +
          (item.campusHint ? ' · 高校线索　' + item.campusHint : '')
      ),
      link(item.url, item.url),
      text(item.pitch)
    )
    card.append(
      row(
        button(
          '采纳并送审',
          () =>
            modal(
              '采纳线索并送审',
              link(item.url, item.url),
              item.campusHint ? hint('高校线索　' + item.campusHint) : null,
              form(
                [
                  field('作品名称', 'name', { max: 60, value: item.title || '' }),
                  field('作者署名', 'author', { max: 40, value: defaultAuthor }),
                  el(
                    'div',
                    'pair',
                    field('作品类型', 'type', { choices: submissionChoices.type }),
                    field('原站语言', 'language', { choices: submissionChoices.language, value: '未标注' }),
                    field('适用设备', 'device', { choices: submissionChoices.device, value: '手机与桌面' }),
                    field('登录要求', 'login', { choices: submissionChoices.login, value: '无需登录' })
                  ),
                  el(
                    'div',
                    'pair',
                    field('进去先试哪一步？（核心操作）', 'task', { max: 160, placeholder: '例如：拖动滑块看变化。' }),
                    field('会看到什么变化？（预期结果）', 'expected', { max: 160, placeholder: '例如：右侧读数实时更新。' })
                  ),
                  field('一句话推荐理由', 'description', { type: 'textarea', max: 240, value: item.pitch }),
                  field('以上信息可公开分享，不含私人链接或访问凭据。', 'consent', { type: 'checkbox' }),
                ],
                '采纳并提交审核',
                (body) => post('/api/review/nominations/' + item.id, { action: 'promote', ...body })
              )
            ),
          'primary'
        ),
        button('忽略', () =>
          confirmAction(
            '忽略线索',
            (item.title || domain) + ' · ' + item.url,
            '确认忽略',
            () => post('/api/review/nominations/' + item.id, { action: 'dismiss' })
          )
        )
      )
    )
    return card
  }

  function profileOrCollection(item) {
    if (item.kind === 'profile') {
      const p = item.entry
      const card = el(
        'article',
        'panel',
        row(el('h3', '', p.name), el('span', 'tag', '创作者简介')),
        hint('提交时间　' + time(p.updated)),
        p.bio ? hint('当前已公开　' + p.bio) : null,
        text('待审新简介　' + p.pendingBio)
      )
      if (p.self) card.append(hint('本人简介，需其他审核员复核。'))
      else {
        card.append(
          row(
            button(
              '通过简介',
              () =>
                confirmAction('通过创作者简介', p.name + '：' + p.pendingBio, '确认公开', () =>
                  post('/api/review/profiles/' + p.userId, { decision: 'approve' })
                ),
              'primary'
            ),
            button('退回简介', () =>
              modal(
                '退回创作者简介',
                text(p.name),
                form([field('退回原因', 'reason', { type: 'textarea', max: 240 })], '确认退回', (body) =>
                  post('/api/review/profiles/' + p.userId, { decision: 'reject', ...body })
                )
              )
            )
          )
        )
      }
      return card
    }
    const c = item.entry
    const itemsList = el(
      'ul',
      'neighbour-list',
      ...(c.items || []).map((entry) =>
        el(
          'li',
          'neighbour-item',
          link(domainOf(entry.url), entry.url),
          entry.note ? hint(entry.note) : null
        )
      )
    )
    const card = el(
      'article',
      'panel',
      row(
        el('h3', '', c.title),
        el('span', 'tag', c.kind === 'neighbours' ? '站长邻站书单' : '个人圈子')
      ),
      hint('创建者　' + c.ownerName + ' · 更新时间　' + time(c.updated)),
      c.intro ? text('导语　' + c.intro) : null,
      itemsList
    )
    if (c.self) card.append(hint('本人创建的书单，需其他审核员复核。'))
    else {
      card.append(
        row(
          button(
            '通过公开',
            () =>
              confirmAction('公开书单', c.ownerName + ' · ' + c.title, '确认公开', () =>
                post('/api/review/collections/' + encodeURIComponent(c.id), { decision: 'approve' })
              ),
            'primary'
          ),
          button('退回', () =>
            modal(
              '退回公开申请',
              text(c.title),
              form([field('退回原因', 'reason', { type: 'textarea', max: 240 })], '确认退回', (body) =>
                post('/api/review/collections/' + encodeURIComponent(c.id), { decision: 'reject', ...body })
              )
            )
          )
        )
      )
    }
    return card
  }

  const tabs = {
    待审核: [data.works.filter((w) => w.status === 'pending'), reviewCard],
    待复核: [
      data.works.filter(
        (w) => w.status === 'paused' || (w.status === 'active' && (w.changed || w.failures))
      ),
      reviewCard,
    ],
    临期复核: [
      data.works
        .filter((w) => w.status === 'active' && (w.expiringSoon || w.renewRequested))
        .sort((a, b) => Boolean(b.renewRequested) - Boolean(a.renewRequested) || a.expiresAt - b.expiresAt),
      reviewCard,
    ],
    已收录: [data.works.filter((w) => w.status === 'active'), reviewCard],
    留言: [data.comments, comment],
    反馈: [data.reports, report],
    认领: [data.claims, claim],
    线索: [data.nominations || [], nomination],
    简介与书单: [
      [
        ...(data.profiles || []).map((entry) => ({ kind: 'profile', entry })),
        ...(data.collections || []).map((entry) => ({ kind: 'collection', entry })),
      ],
      profileOrCollection,
    ],
    记录: [
      data.events,
      (e) =>
        el(
          'div',
          'notice',
          text(e.action + ' · ' + (e.title || e.target)),
          hint((e.name || '系统') + ' · ' + time(e.at) + (e.detail ? ' · ' + e.detail : ''))
        ),
    ],
  }
  const filters = row()
  const list = group()
  function choose(name) {
    tab = name
    const [items, build] = tabs[name]
    for (const btn of filters.children) btn.ariaPressed = String(btn.dataset.tab === name)
    list.replaceChildren(...(items.length ? items.map(build) : [hint('当前没有相关记录。')]))
  }
  for (const [name, [items]] of Object.entries(tabs)) {
    const node = button(name + ' ' + items.length, () => choose(name), 'chip')
    node.dataset.tab = name
    filters.append(node)
  }
  choose(tab)
  const status = state.checks
    ? '自动检查可达性和约定文字，交互任务需人工核验。'
    : '当前未启用外站访问，页面可达性需人工核验。'
  return [
    heading('审核台', status, button('刷新记录', refresh)),
    hint('最近调度时间　' + time(data.maintenance.tick) + '　　上次备份　' + time(data.maintenance.backup)),
    filters,
    list,
  ]
}

export function renderAdmin(data, refresh) {
  const invite = button(
    '创建邀请码',
    async () => {
      const { code, id, expires } = await request('/api/manage/invite', {})
      modal(
        '一次性邀请码',
        copyBox(code),
        hint('编号 ' + id + ' · 有效至 ' + time(expires) + '。只能注册普通会员，完整邀请码仅显示一次。')
      )
      await refresh()
    },
    'primary'
  )
  const invites = el('section', 'panel', el('h2', '', '可用邀请 · ' + data.invites.length))
  for (const item of data.invites)
    invites.append(
      row(
        hint(item.id + ' · 至 ' + time(item.expires)),
        button(
          '撤销',
          () =>
            confirmAction('撤销邀请', item.id, '确认撤销', async () => {
              await request('/api/manage/revoke', { id: item.id })
              close()
              await refresh()
            }),
          'link'
        )
      )
    )
  const list = el('section', 'panel', el('h2', '', '站内账号 · ' + data.users.length))
  for (const user of data.users) {
    const actions = row(
      el('strong', '', user.name),
      hint(roleName[user.role] + (user.state === 'active' ? '' : ' · 已停用'))
    )
    function access(label, action) {
      actions.append(
        button(
          label,
          () =>
            confirmAction(
              label,
              user.name + ' 将退出所有设备，未使用邀请及发布凭据一并失效。',
              '确认',
              async () => {
                await request('/api/manage/access', { name: user.name, action })
                close()
                await refresh()
              }
            ),
          'link'
        )
      )
    }
    if (user.role !== 'admin') {
      if (user.state === 'active') {
        if (user.role === 'reviewer') access('撤销审核权限', 'member')
        else access('授予审核权限', 'reviewer')
        access('停用账号', 'disable')
        access('退出所有设备', 'signout')
      } else access('恢复账号', 'enable')
    }
    list.append(el('div', 'notice', actions))
  }
  return [heading('成员管理', '邀请码仅用于注册。审核权限需逐人授予。', invite), invites, list]
}
