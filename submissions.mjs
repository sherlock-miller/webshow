import { submissionChoices } from './public/choices.js'

// The service and the single-file demo share the same submission rules.
export function createSubmissions(store, sample, reviewed = []) {
  function reject(message, status = 400) {
    throw Object.assign(new Error(message), { status })
  }

  function text(value, label, max) {
    if (typeof value !== 'string' || !value.trim()) reject('请填写' + label + '。')
    if (value.trim().length > max) reject(label + '不能超过 ' + max + ' 个字符。')
    return value.trim()
  }

  function choice(value, label, allowed) {
    if (!allowed.includes(value)) reject('请选择' + label + '。')
    return value
  }

  function publicURL(value) {
    const raw = text(value, '原站地址', 2048)
    let url
    try { url = new URL(raw) } catch { reject('请输入完整的网页地址。') }
    const host = url.hostname.replace(/\.$/, '')
    const labels = host.split('.')
    if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\\u0000-\u001f\u007f]/.test(raw) ||
        host.length > 253 || labels.length < 2 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
        /^(\d+|local|localhost|internal|lan)$/.test(labels.at(-1))) {
      reject('请使用带有公开域名的 HTTP 或 HTTPS 地址。')
    }
    const fragment = new URLSearchParams(url.hash.slice(1).replaceAll('?', '&'))
    const privateKey = /^(access[_-]?token|refresh[_-]?token|id[_-]?token|token|password|api[_-]?key|session([_-]?id)?|secret|auth|signature)$/i
    if (url.username || url.password || [...url.searchParams.keys(), ...fragment.keys()].some((key) => privateKey.test(key))) {
      reject('地址包含登录或授权信息，请改用公开链接。')
    }
    url.hostname = host
    if (!url.hash) url.hash = ''
    if (!url.search) url.search = ''
    return url.href
  }

  function checkURL(value) {
    const url = publicURL(value)
    if (store.hasURL(url)) reject('这个页面已提交过，请在投稿记录中查看。', 409)
    return url
  }

  function details(input) {
    return {
      name: text(input.name, '作品名称', 60),
      author: text(input.author, '作者署名', 40),
      type: choice(input.type, '作品类型', submissionChoices.type),
      language: choice(input.language ?? '未标注', '原站语言', submissionChoices.language),
      device: choice(input.device, '适用设备', submissionChoices.device),
      login: choice(input.login, '登录要求', submissionChoices.login),
      description: text(input.description, '推荐理由', 240),
      task: text(input.task, '核心操作', 160),
      expected: text(input.expected, '预期结果', 160),
    }
  }

  function submit(input) {
    if (!input || typeof input !== 'object') reject('请填写投稿资料。')
    const url = checkURL(input.url)
    const item = {
      id: 'entry-' + crypto.randomUUID(), url, ...details(input),
      role: choice(input.role, '投稿身份', ['reader', 'author']),
      status: 'pending', revision: 1, history: [],
    }
    if (url === sample.url && item.role === 'author') {
      item.proof = {
        path: new URL('webshow-verification.txt', url).pathname,
        code: 'webshow-' + crypto.randomUUID(),
      }
    }
    return save(item, '提交审核')
  }

  function save(item, action, note = '', release) {
    item.updated = new Date().toISOString()
    item.history.unshift({ time: item.updated, action, note, revision: item.revision, release })
    store.put(item)
    return { item }
  }

  function change(id, action, body) {
    const item = store.get(id)
    if (!item) reject('找不到这条投稿。', 404)
    if (action === 'notify') {
      if (!item.claimed || item.url !== sample.url) reject('请先完成示例目录认领。', 403)
      const release = text(body?.release, '发布版本', 48)
      const prior = item.history.find((event) => event.release === release)
      if (prior) {
        if (body.revision !== prior.revision - 1 && body.revision !== item.revision) {
          reject('请核对发布通知对应的投稿版本。', 409)
        }
        return { item, duplicate: true }
      }
      if (!['active', 'changes'].includes(item.status) || body.revision !== item.revision) {
        reject('请核对当前版本和审核状态。', 409)
      }
      const note = text(body.note, '更新说明', 240)
      return save({ ...item, revision: item.revision + 1, release, status: 'pending', note: '' },
        '更新送审', note, release)
    }
    if (item.revision !== body?.revision) reject('版本已变化，请刷新记录后重试。', 409)
    if (action === 'claim') {
      // The local exercise is scoped to exactly one fictional page, never a real domain.
      if (item.claimed || item.status === 'withdrawn') reject('当前状态不能认领。', 409)
      if (item.url !== sample.url || !item.proof || item.proof.path !== body.path || item.proof.code !== body.code) {
        reject('演示验证文件与作品目录不匹配。', 403)
      }
      delete item.proof
      return save({ ...item, claimed: true }, '完成示例目录认领')
    }
    if (action === 'review') {
      if (body.decision === 'changes' && ['pending', 'active'].includes(item.status)) {
        const note = text(body.note, '需要修改的原因', 240)
        return save({ ...item, status: 'changes', note }, '退回修改', note)
      }
      if (item.status !== 'pending') reject('这条投稿当前不在审核队列中。', 409)
      if (body.decision !== 'approve' || body.content !== true || body.functional !== true) {
        reject('请完成内容与功能两项检查。')
      }
      return save({ ...item, status: 'active', note: '' }, '审核通过', '已核对内容与核心操作。')
    }
    if (action === 'withdraw') {
      if (item.status === 'withdrawn') reject('投稿已撤回。', 409)
      return save({ ...item, status: 'withdrawn' }, '撤回投稿')
    }
    if (action === 'edit') {
      if (!['changes', 'withdrawn', 'active'].includes(item.status)) reject('请等待当前版本审核完成。', 409)
      return save({ ...item, ...details(body), revision: item.revision + 1, status: 'pending', note: '' }, '修订后送审')
    }
    reject('投稿操作不存在。', 404)
  }

  function feed() {
    return store.all().filter((item) => item.status === 'active').map((item) => {
      const { id, url, revision, name, author, type, language = '未标注', device, login, description, task, expected } = item
      const demo = item.url === sample.url
      return {
        id, url: demo ? sample.preview : url, name, author, type, language, device, login, description, task, expected,
        external: !demo, theme: demo ? 'sampling' : 'external', version: revision, previewVersion: revision,
        address: demo ? '示例 · ' + url.slice('https://'.length) : undefined,
      }
    })
  }

  function request(path, method, body) {
    if (path === '/api/submissions/check' && method === 'POST') return { url: checkURL(body?.url) }
    if (path === '/api/submissions') {
      if (method === 'GET') return { items: store.all(), sample }
      if (method === 'POST') return submit(body)
    }
    const match = path.match(/^\/api\/submissions\/([\w-]+)\/([a-z]+)$/)
    if (method === 'POST' && match) return change(match[1], match[2], body)
    reject('投稿操作不存在。', 404)
  }

  for (const { id, role, url, reviewedAt, reviewNote, ...input } of reviewed) {
    store.insert({
      id, role, url: publicURL(url), ...details(input), status: 'active', revision: 1, updated: reviewedAt,
      history: [{ time: reviewedAt, action: '审核通过', note: reviewNote, revision: 1 }],
    })
  }
  return { request, feed }
}
