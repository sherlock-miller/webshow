import {
  $, state, el, button, row, group, hint, text, field, form, modal, close, request,
  link, icon, toast, prettyDate, warn, copyBox, time,
} from './ui.js'
import { login } from './account.js'
import { showWork, artwork } from './discovery.js'
import { discuss } from './community.js'

let tab = '动态'
let refresh
export function setupCircle(update) {
  refresh = update
}
const relation = (id) => state.circle?.people.find((p) => p.id === id)
const worksBy = (person) => state.sites.filter((s) => s.creator?.id === person.id)

function paintFollow(node) {
  const p = relation(Number(node.dataset.follow))
  node.ariaPressed = String(Boolean(p?.following))
  node.title = p?.following ? '取消站内关注' : '在 Webshow 关注'
  node.textContent = p?.following ? (p.follower ? '互相关注' : '已关注') : (p?.follower ? '回关' : '关注')
  if (!p?.following) node.prepend(icon('plus'))
}

export function followButton(person) {
  if (person.id === state.user?.id) return el('span', 'tag', '我')
  const node = button('', async () => {
    if (!state.user) return login()
    const on = node.ariaPressed !== 'true'
    const { circle } = await request('/api/follow', { id: person.id, name: person.name, on })
    state.circle = circle
    for (const other of document.querySelectorAll('[data-follow]')) paintFollow(other)
    if (location.hash === '#circle') await refresh()
    if (!$('dialog').open)
      toast(!on ? '已取消关注' : relation(person.id)?.follower ? '你们已成为朋友' : '已关注，在「朋友」里看新作品')
  }, 'follow')
  node.dataset.follow = person.id
  paintFollow(node)
  return node
}

export function personButton(person) {
  return button(person.name, () => profile(person), 'link person-name')
}

function personRow(person) {
  return el('div', 'row person', el('span', 'avatar', person.name[0].toUpperCase()),
    personButton(person), followButton(person))
}

function workCard(site, byline = true) {
  const open = button('', () => showWork(site.id), 'circle-cover')
  open.append(artwork(site), el('span', 'stack',
    el('small', 'muted', site.type + ' · ' + prettyDate(site.reviewed)),
    el('strong', '', site.name), el('span', 'muted', site.task)), icon('arrow'))
  const comments = button('评论 ' + site.replies, () => discuss(site, refresh), 'link')
  comments.prepend(icon('comment'))
  return el('article', 'panel circle-work', open,
    row(byline ? personRow(site.creator) : hint(site.device), comments))
}

async function startGithub(person = null) {
  if (!state.user) return login()
  const { url } = await request('/api/github/start', person ? { id: person.id, login: person.github } : {})
  location.assign(url)
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function libraryFlowUrl(col) {
  const hosts = [...new Set((col.items || []).filter((i) => i.directory).map((i) => domainOf(i.url)))]
  if (!hosts.length) return null
  const params = new URLSearchParams({ list: col.title, hosts: hosts.join(','), flow: '1' })
  return '/showcase/library/index.html#' + params.toString()
}

function renderCollectionBlock(col) {
  const heading = (col.kind === 'neighbours' ? '站长邻站书单 · ' : '个人圈子 · ') + col.title
  const flowHref = libraryFlowUrl(col)
  const flowLink = flowHref
    ? Object.assign(el('a', 'outline flow-entry', '顺着书单连续逛', icon('right')), {
        href: flowHref,
      })
    : null
  const list = el(
    'ul',
    'neighbour-list',
    ...(col.items || []).map((item) => {
      const siteTitle =
        item.directory?.name ||
        state.sites.find((s) => s.id === item.workId)?.name ||
        domainOf(item.url)
      return el(
        'li',
        'neighbour-item',
        row(el('strong', '', siteTitle), link(domainOf(item.url), item.url)),
        item.note ? hint(item.note) : null
      )
    })
  )
  return el(
    'section',
    'panel neighbours-box',
    row(el('h3', '', heading), flowLink),
    col.intro ? text(col.intro) : null,
    list
  )
}

async function profile(person) {
  try {
    const data = await request('/api/users/' + encodeURIComponent(person.name))
    const works = [...(data.works || worksBy(person))]
    if (data.featuredWork) {
      works.sort((a, b) => (a.id === data.featuredWork ? -1 : b.id === data.featuredWork ? 1 : 0))
    }
    const github =
      data.github &&
      row(
        link('GitHub @' + data.github, 'https://github.com/' + data.github),
        state.githubEnabled && state.user?.id !== data.id
          ? button('在 GitHub 关注', () => startGithub(person))
          : null
      )
    const workCards = works.map((s) => {
      const card = workCard(s, false)
      if (s.id === data.featuredWork) card.prepend(el('span', 'tag', '代表作'))
      return card
    })
    const collections = (data.collections || []).map((col) => renderCollectionBlock(col))
    modal(
      '个人主页',
      row(
        el('strong', '', data.name),
        data.campus ? el('span', 'tag', data.campus) : null,
        followButton(person)
      ),
      github,
      data.bio ? el('p', 'profile-bio', data.bio) : null,
      data.pendingBio ? el('p', 'notice-inline', '审核中的简介：' + data.pendingBio) : null,
      hint(works.length ? '公开作品 · ' + works.length : '暂时没有公开作品。'),
      ...workCards,
      ...collections
    )
  } catch (err) {
    warn(err)
  }
}

function find() {
  const result = group()
  result.setAttribute('role', 'status')
  modal('找同学', hint('输入完整的 Webshow 用户名，或在已绑定的 GitHub 账号前加 @。'),
    form([field('用户名或 @GitHub 账号', 'query', { max: 40 })], '查找', async (body) => {
      const { person } = await request('/api/people', body)
      result.replaceChildren(person ? personRow(person) : hint('没有找到这个账号，请核对完整用户名。'))
    }), result)
}

function githubSettings() {
  const github = state.circle.github
  if (state.user.name.startsWith('@')) return modal('我的 GitHub',
    link('@' + github, 'https://github.com/' + github), hint('此账号用于登录 Webshow。'))
  modal('我的 GitHub',
    github ? link('@' + github, 'https://github.com/' + github) : hint('尚未关联 GitHub。'),
    hint('绑定后，其他人可在你的个人主页查看 GitHub 账号，也能通过 @账号 找到你。站内关注与 GitHub 关注相互独立。'),
    state.githubEnabled
      ? button(github ? '重新授权绑定' : '授权绑定 GitHub', () => startGithub(), 'primary')
      : hint('此服务尚未配置 GitHub 授权。你仍可用 Webshow 用户名交朋友。'),
    github ? button('解除绑定', async () => {
      await request('/api/github/unlink', {})
      close()
      await refresh()
    }, 'danger') : null)
}

export async function finishGithub(params) {
  try {
    if (!params.get('code')) throw new Error('本次 GitHub 授权未完成。')
    const base = state.user ? '/api/github/' : '/api/github/login/'
    const result = await request(base + 'exchange', {
      code: params.get('code'), state: params.get('state'),
    })
    const payload = { state: result.state }
    if (!state.user) return modal('使用 GitHub 登录',
      text('以 @' + result.login + ' 参与评论和互关。首次登录将保存 GitHub 编号并展示用户名，无需另设密码。'),
      button('同意使用规则并登录', async () => {
        await request(base + 'confirm', { ...payload, accept: true })
        location.reload()
      }, 'primary'))
    const follow = result.follow
    modal('确认 GitHub 操作',
      text(follow ? '使用 @' + result.login + ' 在 GitHub 上关注 @' + follow + '？'
        : '将 GitHub @' + result.login + ' 公开关联到 Webshow 用户「' + state.user.name + '」？'),
      hint('两分钟内有效。此操作不会改变 Webshow 的关注关系。'),
      row(button(follow ? '确认关注' : '确认绑定', async () => {
        await request('/api/github/confirm', payload)
        close()
        toast(follow ? '已在 GitHub 关注 @' + follow : 'GitHub 账号已绑定')
        await refresh()
      }, 'primary'), button('取消', async () => {
        await request('/api/github/cancel', payload)
        close()
      })))
  } catch (err) { warn(err) }
}

const VISIBILITY_LABEL = {
  private: '仅自己可见',
  pending_public: '公开审核中',
  public: '已公开',
}

async function openMemberInviteModal() {
  const quota = state.profile?.inviteQuota ?? 0
  if (quota < 1) {
    toast('当前没有可用的同行邀请配额。')
    return
  }
  modal(
    '签发同行邀请码',
    text('当前剩余配额：' + quota + ' 枚。'),
    hint('签发后将消耗 1 枚配额，生成 7 天内单次有效的普通会员邀请码，请勿公开张贴。'),
    row(
      button(
        '确认签发',
        async () => {
          const result = await request('/api/invites/member', {})
          if (state.profile) state.profile.inviteQuota = result.remaining
          modal(
            '同行邀请码',
            copyBox(result.code),
            hint(
              '编号 ' +
                result.id +
                ' · 有效至 ' +
                time(result.expires) +
                '。仅限注册普通会员，完整邀请码仅显示一次，剩余配额 ' +
                result.remaining +
                ' 枚。'
            )
          )
          await refresh()
        },
        'primary'
      ),
      button('取消', close)
    )
  )
}

async function openProfileAndCollectionsModal() {
  const [{ collections }, mine] = await Promise.all([
    request('/api/collections?mine=1'),
    request('/api/users/' + encodeURIComponent(state.user.name)),
  ])
  const hasClaimed = state.sites.some((s) => s.creator?.id === state.user.id && s.verified)
  const featuredSelect = el('select')
  featuredSelect.name = 'featuredWork'
  featuredSelect.add(new Option('不置顶代表作', ''))
  for (const w of mine.works || []) featuredSelect.add(new Option(w.name, w.id))
  featuredSelect.value = mine.featuredWork || ''

  const profileForm = form(
    [
      mine.pendingBio ? el('p', 'notice-inline', '审核中的简介：' + mine.pendingBio) : null,
      field('高校标签（选填，最多 24 字）', 'campus', {
        max: 24,
        required: false,
        value: mine.campus || '',
      }),
      field('个人简介（选填，非空修改需审核后公开，清空立即生效）', 'bio', {
        type: 'textarea',
        max: 160,
        required: false,
        value: mine.pendingBio ?? mine.bio ?? '',
      }),
      mine.works?.length ? el('label', 'field', '置顶代表作', featuredSelect) : null,
    ].filter(Boolean),
    '保存个人资料',
    async (body) => {
      const updated = await request('/api/profile', body)
      state.profile = updated
      toast(updated.pendingBio ? '简介已提交审核，其余资料已更新。' : '个人资料已保存。')
      await refresh()
      await openProfileAndCollectionsModal()
    }
  )

  const editorWrap = group()
  function openEditor(col = null, defaultKind = 'circle') {
    const kind = col?.kind || defaultKind
    const itemsBox = group()
    function addItemRow(url = '', note = '') {
      const urlInput = el('input')
      urlInput.type = 'url'
      urlInput.placeholder = '输入在架收录站点 URL（https://...）'
      urlInput.value = url
      urlInput.maxLength = 300
      const noteInput = el('input')
      noteInput.type = 'text'
      noteInput.placeholder = '单站推荐语（选填，最多 140 字）'
      noteInput.value = note
      noteInput.maxLength = 140
      const itemRow = el(
        'div',
        'collection-item-row',
        urlInput,
        noteInput,
        button('移除', () => itemRow.remove(), 'link')
      )
      itemsBox.append(itemRow)
    }
    if (col?.items?.length) {
      for (const item of col.items) addItemRow(item.url, item.note)
    } else {
      addItemRow()
    }

    const candidates = state.sites.filter((s) => s.url)
    const quickPick = el('select')
    quickPick.add(new Option('从站内在架作品快速添加…', ''))
    for (const s of candidates.slice(0, 80)) quickPick.add(new Option(s.name + ' · ' + domainOf(s.url), s.url))
    quickPick.onchange = () => {
      if (!quickPick.value) return
      const empty = [...itemsBox.querySelectorAll('.collection-item-row')].find(
        (r) => !r.querySelector('input[type=url]').value.trim()
      )
      if (empty) empty.querySelector('input[type=url]').value = quickPick.value
      else addItemRow(quickPick.value, '')
      quickPick.value = ''
    }

    const kindSelect = el('select')
    kindSelect.name = 'kind'
    kindSelect.add(new Option('个人主题圈子（上限 24 站）', 'circle'))
    if (hasClaimed || kind === 'neighbours') {
      kindSelect.add(new Option('站长邻站书单（上限 12 站）', 'neighbours'))
    }
    kindSelect.value = kind
    if (col) kindSelect.disabled = true

    const editorForm = form(
      [
        el('h3', '', col ? '编辑「' + col.title + '」' : kind === 'neighbours' ? '新建站长邻站书单' : '新建个人圈子'),
        el('label', 'field', '类型', kindSelect),
        field('圈名 / 书单标题', 'title', { max: 40, value: col?.title || '' }),
        field('策展导语（选填，最多 200 字）', 'intro', {
          type: 'textarea',
          max: 200,
          required: false,
          value: col?.intro || '',
        }),
        el('label', 'field', '收录站点（仅支持在架已核验站点）', quickPick),
        itemsBox,
        button('再加一站', () => addItemRow(), 'outline'),
        field('申请公开展示（需审核员审核通过后对访客可见）', 'requestPublic', {
          type: 'checkbox',
          required: false,
          value: col ? col.visibility !== 'private' : false,
        }),
      ],
      col ? '保存修改' : '创建并保存',
      async (body) => {
        const items = [...itemsBox.querySelectorAll('.collection-item-row')]
          .map((r) => ({
            url: r.querySelector('input[type=url]').value.trim(),
            note: r.querySelector('input[type=text]').value.trim(),
          }))
          .filter((item) => item.url)
        await request('/api/collections', {
          id: col?.id || undefined,
          kind: col ? col.kind : body.kind,
          title: body.title,
          intro: body.intro,
          requestPublic: body.requestPublic,
          items,
        })
        toast(body.requestPublic ? '已保存并提交公开审核。' : '书单已保存。')
        await openProfileAndCollectionsModal()
      }
    )
    editorWrap.replaceChildren(editorForm)
  }

  const listWrap = group()
  if (!collections.length) {
    listWrap.append(hint('还没有创建个人圈子或站长邻站书单。'))
  } else {
    for (const col of collections) {
      listWrap.append(
        el(
          'div',
          'panel',
          row(
            el('strong', '', col.title),
            el('span', 'tag', col.kind === 'neighbours' ? '站长邻站书单' : '个人圈子'),
            el('span', 'tag', VISIBILITY_LABEL[col.visibility] || col.visibility)
          ),
          col.intro ? hint(col.intro) : null,
          hint('已收录 ' + col.items.length + ' 站'),
          row(
            button('编辑', () => openEditor(col)),
            button(
              '删除',
              async () => {
                await request('/api/collections/' + encodeURIComponent(col.id) + '/delete', {})
                toast('已删除。')
                await openProfileAndCollectionsModal()
              },
              'danger'
            )
          )
        )
      )
    }
  }

  const hasNeighbours = collections.some((c) => c.kind === 'neighbours')
  modal(
    '我的资料与书单',
    el('h2', '', '创作者资料'),
    profileForm,
    el('h2', '', '我的云圈子与站长邻站书单'),
    !hasClaimed ? hint('提示：需至少拥有 1 件已认领的在架作品，才能创建「站长邻站书单」。') : null,
    row(
      button('新建个人圈子', () => openEditor(null, 'circle')),
      hasClaimed && !hasNeighbours ? button('新建站长邻站书单', () => openEditor(null, 'neighbours'), 'primary') : null
    ),
    listWrap,
    editorWrap
  )
}

export function renderCircle(data) {
  const { people } = data
  const following = people.filter((p) => p.following)
  const friends = following.filter((p) => p.follower)
  const followers = people.filter((p) => p.follower)
  const ids = new Set(following.map((p) => p.id))
  const works = state.sites.filter((site) => ids.has(site.creator?.id))
  const sections = { 动态: works, 朋友: friends, 关注: following, 粉丝: followers }
  const empty = {
    动态: following.length ? '关注的人还没有公开作品。' : '去找一位同学，或在作品和评论旁点「关注」。',
    朋友: '互相关注后，你们就会出现在这里。', 关注: '还没有关注任何人。', 粉丝: '还没有人关注你。',
  }
  const quota = state.profile?.inviteQuota ?? 0
  const share = button('分享名片', () => modal('我的好友名片',
    hint('把这段话发给同学。对方登录后可以找到你并关注。'),
    copyBox('来 Webshow 找我，打开「朋友 → 找同学」，搜索「' + state.user.name + '」 ' + location.origin + '/#circle')))
  const intro = el('div', 'intro', el('div', '', el('h1', '', '我的圈子'),
    hint('互相关注就能成为朋友。在这里看你关注的人发布的作品。')),
    row(
      share,
      button('我的资料与书单', openProfileAndCollectionsModal),
      quota > 0 ? button('邀请同行 (剩余 ' + quota + ')', openMemberInviteModal) : null,
      button('我的 GitHub', githubSettings),
      button('找同学', find, 'primary')
    ))
  const tabs = row()
  const body = group()
  function paint() {
    tabs.replaceChildren(...Object.keys(sections).map((name) => {
      const node = button(name === '动态' ? '关注动态' : name + ' ' + sections[name].length, () => {
        tab = name
        paint()
      }, 'chip')
      node.ariaPressed = String(tab === name)
      return node
    }))
    const entries = sections[tab]
    if (!entries.length) {
      const discover = Object.assign(el('a', 'link', '去发现作品', icon('right')), { href: '#discover' })
      body.replaceChildren(el('div', 'empty', hint(empty[tab]), discover))
    } else if (tab === '动态') {
      body.replaceChildren(...entries.map((site) => workCard(site)))
    } else {
      body.replaceChildren(...entries.map((p) =>
        el('div', 'panel member', personRow(p),
          button('作品 ' + worksBy(p).length, () => profile(p), 'link'))))
    }
  }
  paint()
  return [intro, tabs, body]
}
