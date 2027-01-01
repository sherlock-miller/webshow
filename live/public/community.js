import {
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
  request,
  toast,
  time,
  prettyDate,
  actionPath,
} from './ui.js'
import { login } from './account.js'
import { personButton, followButton } from './circle.js'

export function askClaim(site, refresh) {
  if (!state.user) return login()
  return request(actionPath(site, 'challenge'), {}).then(({ url, urls, proof, expires }) => {
    const list = Array.isArray(urls) && urls.length ? urls : [url]
    const dual = list.length > 1
    const act = button(
      '我已放置文件，开始验证',
      async () => {
        const result = await request(actionPath(site, 'verify'), {})
        close()
        toast(result.granted ? '目录认领成功，有效期 90 天。' : '已核对目录，等待审核员确认维护权。')
        await refresh()
      },
      'primary'
    )
    act.disabled = !state.checks
    modal(
      '认领作品',
      text(
        dual
          ? '请在你管理的原站放置纯文本文件，以下任选一个地址即可（可将随机内容保存至 /webshow-verification.txt 或 /.well-known/webshow.txt）。验证完成后可以移除，此验证只用于这一件作品。'
          : '请在你管理的原站放置纯文本文件。地址和内容如下，验证完成后可以移除。此验证只用于这一件作品。'
      ),
      ...list.map((target) => copyBox(target)),
      copyBox(proof),
      hint('有效至 ' + time(expires) + '。接管他人推荐的作品还需审核员确认。'),
      state.checks ? act : hint('当前部署未开放外站连接。联网巡检启用后再进行认领。')
    )
  })
}

function report(site, comment = null) {
  if (!state.user) return login()
  modal(
    comment ? '反馈评论' : '反馈作品',
    text(site.name),
    form(
      [
        field('反馈原因', 'text', {
          type: 'textarea',
          max: 300,
          placeholder: '失效、错误、侵权或滥用，请说明具体问题。',
        }),
      ],
      '提交反馈',
      async (body) => {
        await request(actionPath(site, 'report'), { ...body, comment })
        close()
        toast('已收到反馈，处理结果会发送到站内通知。')
      }
    )
  )
}

export function more(site, refresh) {
  const list = group(
    hint(
      site.external
        ? '最近人工复核于 ' + prettyDate(site.reviewed) + '。访问时遵循原站的隐私规则。'
        : 'Webshow 自制互动作品，可在本站直接体验。'
    ),
    button('复制作品链接', () => modal('分享作品', copyBox(location.origin + '/?work=' + site.id))),
    button('反馈问题或侵权', () => report(site))
  )
  if (site.external)
    list.append(
      button('复制原站地址', () => modal('原站地址', copyBox(site.url))),
      button('我是作者，申请认领', () => askClaim(site, refresh))
    )
  modal(site.name, list)
}

export async function discuss(site, refresh, panel = null) {
  const list = group()
  const editor = group()
  let replying
  function compose(target = null) {
    replying = target
    if (!state.user) {
      editor.replaceChildren(button('登录后评论', () => login(), 'primary'))
      return
    }
    const node = form(
      [
        field(target ? '回复 ' + target.name : '写评论', 'text', {
          type: 'textarea',
          max: 500,
          placeholder: '说说你的体验，或给作者一条建议…',
        }),
      ],
      '提交审核',
      async (body) => {
        await request(actionPath(site, 'comment'), { ...body, comment: replying?.id })
        compose()
        list.replaceChildren()
        await page()
        editor.prepend(hint('评论已提交，审核通过后公开。'))
      }
    )
    if (target) node.append(button('取消回复', () => compose(), 'link'))
    editor.replaceChildren(node)
  }
  async function page(before) {
    const data = await request(actionPath(site, 'comments') + (before ? '?before=' + before : ''))
    if (!before && !data.comments.length) list.append(hint('还没有评论。来分享第一条使用体验。'))
    for (const message of data.comments) {
      const person = { id: message.userId, name: message.name, github: message.github }
      const line = row(person.id ? personButton(person) : el('strong', '', person.name),
        person.id && person.id === site.creator?.id ? el('span', 'tag', '作者') : null,
        el('time', 'muted', time(message.at)),
        person.id && !message.mine ? followButton(person) : null)
      if (message.status === 'pending') line.append(el('span', 'tag', '仅自己可见 · 待审核'))
      const actions = row()
      if (state.user && message.status === 'active')
        actions.append(
          button(
            '回复',
            () => {
              compose(message)
              editor.querySelector('textarea').focus()
            },
            'link'
          )
        )
      if (message.mine)
        actions.append(
          button(
            '删除',
            async (e) => {
              if (e.currentTarget.textContent !== '确认删除') {
                e.currentTarget.textContent = '确认删除'
                return
              }
              await request('/api/comments/delete', { id: message.id })
              await refresh()
              if (!panel) await discuss(site, refresh)
            },
            'link'
          )
        )
      else actions.append(button('举报', () => report(site, message.id), 'link'))
      list.append(
        el(
          'article',
          'notice',
          line,
          message.replyTo ? hint('回复 ' + message.replyTo) : null,
          text(message.body),
          actions
        )
      )
    }
    if (data.more) {
      const next = button('更早的评论', async () => {
        await page(data.comments.at(-1).id)
        next.remove()
      })
      list.append(next)
    }
  }
  compose()
  await page()
  const share = button('分享评论区', () => {
    const url = location.origin + (panel ? '/' + location.hash : '/?work=' + encodeURIComponent(site.id) + '#discussion')
    share.replaceWith(copyBox(url))
  }, 'link')
  if (panel) panel.append(share, editor, list)
  else modal('评论区', row(text(site.name), share), editor, list)
}
