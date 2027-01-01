import {
  $,
  state,
  el,
  button,
  row,
  group,
  hint,
  text,
  form,
  field,
  modal,
  close,
  copyBox,
  roleName,
  request,
  icon,
  guard,
  time,
} from './ui.js'
import { personButton, followButton } from './circle.js'

const ruleText = () => [
  text('登录用户可以通过完整用户名找到你。作者投稿获准公开后会显示站内账号。站内关注会通知对方，关注和粉丝列表仅本人可见。自愿绑定的 GitHub 账号会公开展示，授权后仍需确认才会绑定或在 GitHub 上关注。'),
  text(
    '欢迎浏览和收藏独立网页。请分享公开、来源清楚的具体作品，确保署名准确，拥有相应的分享和展示许可。禁止冒名、骚扰、违法内容、恶意跳转、垃圾信息和侵犯他人权益。'
  ),
  text(
    '投稿和评论会经审核后公开。评论公开显示用户名，请勿提交私人信息。发布者可删除评论、撤回投稿。作品菜单可反馈失效、滥用及侵权问题，也可直接联系运营者申请复核或删除。'
  ),
  text(
    '本站提供外链，访问时原站会收到连接请求并适用其自身规则。浏览卡片不会加载外站。已收录的公开入口及主动申请验证的目录，可由服务发起可达性、页面文字或验证文件检查。'
  ),
  text(
    '登录使用必要的会话 Cookie。游客收藏、浏览条件和排序偏好保存在浏览器内。随机浏览用本标签页记录的作品编号减少重复，不上传这份记录。登录后收藏和点赞存到账号。账号保存用户名、密码和恢复码的不可逆摘要，登录最多 7 天，连续 24 小时无活动需要重新登录。'
  ),
  text(
    '本站记录投稿、处理历史、留言、举报和通知，向维护人提供汇总打开次数和收藏数。点击按日汇总，通知与点击统计保留约 90 天，管理日志及已处理的反馈保留约 180 天。兴趣排序在浏览器内参考收藏、点赞和语言偏好。自动模式会参考浏览器语言，可选不限语言或切回默认排序。'
  ),
  text(
    '注销会撤回维护的投稿、清空留言与互动、移除用户名和登录凭据。审核记录、已提交的作品资料和待处理的反馈可为追溯保留。备份随运营者的轮换计划到期。'
  ),
  hint('联系运营者　' + state.contact),
]

const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('webshow-login') : null
if (channel)
  channel.onmessage = () => {
    if (!state.savingRecovery) location.reload()
  }
const reload = () => {
  channel?.postMessage('update')
  location.reload()
}

function showRecovery(code) {
  const dialog = $('dialog')
  // A trip to a password manager can trigger a background session refresh.
  // Keep the only copy visible until the user has explicitly saved it.
  state.savingRecovery = true
  $('close').hidden = true
  dialog.oncancel = (event) => event.preventDefault()
  const done = button('已妥善保存，继续使用', close, 'primary')
  modal(
    '请保存一次性恢复码',
    text(
      '密码遗失时，使用用户名和恢复码即可重设密码。此码仅显示一次，任何取得它的人都能接管账号，请单独保管。'
    ),
    copyBox(code),
    done
  )
  dialog.addEventListener(
    'close',
    () => {
      $('close').hidden = false
      dialog.oncancel = null
      state.savingRecovery = false
      reload()
    },
    { once: true }
  )
}

export function login(mode = 'login') {
  const signUp = mode === 'register'
  const recover = mode === 'recover'
  const change = mode === 'password'
  const title = { login: '登录', register: '邀请码注册', recover: '找回账号', password: '修改密码' }[mode]
  const entries = []
  if (!change)
    entries.push(
      field('用户名', 'name', {
        max: 24,
        autocomplete: 'username',
        min: 2,
        placeholder: '汉字、数字、英文字母等',
      })
    )
  if (signUp || recover)
    entries.push(field(signUp ? '邀请码' : '一次性恢复码', 'code', { max: 80, type: 'password' }))
  if (!recover && !signUp)
    entries.push(
      field(change ? '原密码' : '密码', 'password', {
        type: 'password',
        autocomplete: 'current-password',
        max: 256,
      })
    )
  if (mode !== 'login') {
    entries.push(
      field(signUp ? '密码' : '新密码', signUp ? 'password' : 'newPassword', {
        type: 'password',
        autocomplete: 'new-password',
        min: 15,
        max: 256,
        placeholder: '建议使用独立长口令，至少 15 个字符',
      })
    )
    if (signUp) {
      entries.push(
        el('details', 'rules', el('summary', '', '使用规则与隐私说明'), ...ruleText()),
        field('已阅读并同意使用规则与隐私说明', 'accept', { type: 'checkbox' })
      )
    } else entries.push(hint('将退出其他设备，并停用旧恢复码、发布凭据和你签发的未使用邀请。'))
  }
  const node = form(entries, signUp ? '注册并登录' : recover ? '重设密码' : title, async (body) => {
    const { recovery } = await request('/api/auth/' + mode, body)
    if (recovery) showRecovery(recovery)
    else reload()
  })
  const actions =
    mode === 'login'
      ? row(
          button('使用邀请码注册', () => login('register'), 'link'),
          button('忘记密码', () => login('recover'), 'link')
        )
      : !change
        ? button('返回登录', () => login(), 'link')
        : null
  const github = mode === 'login' && state.githubEnabled ? button('使用 GitHub 登录', async () => {
    const { url } = await request('/api/github/login/start', {})
    location.assign(url)
  }, 'primary') : null
  modal(title, github, node, actions)
}

function account() {
  if (!state.user) return login()
  const actions = group(
    hint(roleName[state.user.role] + ' · ' + state.user.name),
    state.user.name.startsWith('@') ? hint('通过 GitHub 登录。注销请联系运营者。') : button('修改密码', () => login('password')),
    button('退出登录', async () => {
      await request('/api/auth/logout', {})
      reload()
    })
  )
  if (state.user.role === 'member' && !state.user.name.startsWith('@'))
    actions.append(
      button(
        '注销账号',
        () => {
          modal(
            '永久注销账号',
            text('将撤回你的投稿，删除账号、收藏、点赞、评论、站内关注和 GitHub 关联。操作不可撤销。'),
            form(
              [
                field('输入当前密码', 'password', {
                  type: 'password',
                  max: 256,
                  autocomplete: 'current-password',
                }),
              ],
              '确认永久注销',
              async (body) => {
                await request('/api/auth/delete', body)
                location.hash = 'discover'
                reload()
              }
            )
          )
        },
        'danger'
      )
    )
  modal('我的账号', actions)
}

export function paintUser() {
  const user = state.user
  $('account').disabled = false
  $('account').replaceChildren(icon('user'), el('span', '', user?.name ?? '登录'))
  $('notices').hidden = !user
  $('notices').classList.toggle('unread', !!state.unread)
  $('notices').replaceChildren(icon('bell'))
  const policyEl = $('policy')
  const policy = (state.policy || '').trim()
  policyEl.hidden = !policy
  if (!policy) {
    policyEl.textContent = ''
    return
  }
  const icp = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]ICP备\d+号(?:-\d+)?/.exec(policy)
  if (!icp) {
    policyEl.textContent = policy
    return
  }
  const parts = []
  if (icp.index > 0) parts.push(document.createTextNode(policy.slice(0, icp.index)))
  const link = document.createElement('a')
  link.href = 'https://beian.miit.gov.cn/'
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = icp[0]
  parts.push(link)
  const rest = policy.slice(icp.index + icp[0].length)
  if (rest) parts.push(document.createTextNode(rest))
  policyEl.replaceChildren(...parts)
}

export function bindAccount(showWork) {
  $('account').onclick = account
  $('about').onclick = () => modal('使用规则与隐私', ...ruleText())
  $('contact').onclick = () =>
    modal(
      '联系与反馈',
      text('反馈失效页面、作品授权或账号问题时，请附上对应的作品名称与原网址。请勿提交密码和私密链接。'),
      copyBox(state.contact)
    )
  $('takedown').onclick = () =>
    modal(
      '侵权与撤下指引',
      text('1. 已认领作者可在「我的投稿」中一键撤回作品，立即停止对外展示与分发。'),
      text('2. 任意登录用户可在作品卡片右上角「…」菜单中提交版权、失效或合规反馈。'),
      text('3. 权利人或未注册作者请通过下方联系方式提供原网址、权利证明及说明，核实后将及时下架。'),
      copyBox(state.contact)
    )
  $('notices').onclick = guard($('notices'), async () => {
    const { items } = await request('/api/notices')
    // A work can be approved or withdrawn between the last poll and opening this menu.
    if (items.some(item=>item.work)) state.sites = (await request('/api/feed')).sites
    const available = new Map(state.sites.map(site=>[site.id,site]))
    const list = group()
    for (const item of items) {
      const person = { id: item.actorId, name: item.actor, github: item.github }
      const entry = el('article', 'notice', hint(time(item.at)), person.id
        ? row(personButton(person), '关注了你', followButton(person)) : text(item.message))
      const site = available.get(item.work)
      if (site)
        entry.append(row(hint(site.name), button('查看作品', () => showWork(item.work), 'link')))
      else if (item.work?.startsWith('dir-'))
        entry.append(button('查看评论', () => {
          close()
          location.hash = 'comments/' + item.work
        }, 'link'))
      list.append(entry)
    }
    modal('站内通知', items.length ? list : hint('暂无通知。这里会显示关注作者的新作品、关注消息和审核结果。'))
    if (items.length && state.unread) {
      await request('/api/notices/read', { through: items[0].id })
      state.unread = 0
      paintUser()
    }
  })
}
