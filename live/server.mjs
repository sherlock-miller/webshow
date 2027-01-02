import { readFileSync, readdirSync, statSync } from 'node:fs'
import { isIP } from 'node:net'
import { createServer } from 'node:http'
import { join, resolve as resolvePath } from 'node:path'
import { catalog } from '../catalog.mjs'
import { renderSite } from '../sites.mjs'
import { createAPI } from './api.mjs'
import { digest } from './auth.mjs'
import { createChecks } from './checks.mjs'
import { openDB, fail, checkClock, dataRoot } from './db.mjs'
import { relayServer } from './relay.mjs'
import { COVER_MAX_BYTES, coverFiles, directoryFiles } from './directory.mjs'

const here = (path) => new URL(path, import.meta.url)
const csp =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
const labCsp =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox allow-scripts"
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  webp: 'image/webp',
  png: 'image/png',
}
const textTypes = new Set(['html', 'js', 'css', 'svg', 'txt'])
const mediaCoverRoute = /^\/media\/covers\/([a-f0-9]{16}\.webp)$/
const workCoverRoute = /^\/media\/covers\/works\/([a-z0-9-]{8,48}-r\d+\.webp)$/

export function configFromEnv(env = process.env, local = false) {
  const port = Number(env.WEBSHOW_LIVE_PORT ?? 4310)
  const tunnel = Number(env.WEBSHOW_TUNNEL_PORT ?? 0)
  for (const p of [port, tunnel])
    if (!Number.isInteger(p) || p < 0 || p > 65535 || (p > 0 && p < 1024)) {
      throw new Error('无效的监听端口。')
    }
  const url = URL.parse(env.WEBSHOW_LIVE_ORIGIN)
  if (!local && (!port || !url || url.protocol !== 'https:' || url.origin !== env.WEBSHOW_LIVE_ORIGIN)) {
    throw new Error('正式服务必须指定 WEBSHOW_LIVE_ORIGIN，格式为 https://域名，不含路径及尾斜杠。')
  }
  const contact = (env.WEBSHOW_CONTACT ?? '').trim()
  if (!local && (!contact || contact.length > 150))
    throw new Error('请通过 WEBSHOW_CONTACT 指定运营者联系方式。')
  if (!['on', 'off', 'relay', undefined].includes(env.WEBSHOW_EXTERNAL))
    throw new Error('WEBSHOW_EXTERNAL 只能为 on、off 或 relay。')
  if (local && env.NODE_ENV === 'production') throw new Error('生产环境不能使用 --local。')
  const clientId = env.WEBSHOW_GITHUB_CLIENT_ID?.trim()
  const secret = env.WEBSHOW_GITHUB_CLIENT_SECRET?.trim()
  if (Boolean(clientId) !== Boolean(secret)) throw new Error('GitHub 授权配置不完整。')
  const rawCoversDir = (env.WEBSHOW_COVERS_DIR ?? '').trim()
  return {
    github: clientId ? { clientId, secret } : null,
    port,
    origin: local ? null : url.origin,
    contact: contact || '本机测试，请联系部署者',
    tunnel: tunnel ? 'http://127.0.0.1:' + tunnel : null,
    policy: env.WEBSHOW_FOOTER || '',
    relay: env.WEBSHOW_EXTERNAL === 'relay',
    enabled: (env.WEBSHOW_EXTERNAL ?? (local ? 'off' : 'on')) !== 'off',
    coversDir: rawCoversDir ? resolvePath(rawCoversDir) : null,
  }
}

// Only the slot boundaries are shared with the public templates. The enclosed
// links, attribute order and copy can change without changing this adapter.
export function adaptShowcaseHTML(file, html) {
  function broken() {
    throw new Error('Showcase HTML slot contract broken in ' + file)
  }
  // The public meta policy also applies alongside our HTTP header. Only the
  // account copy needs to call the same-origin session and bookmark APIs.
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none';`
  const start = html.indexOf(policy)
  const end = html.indexOf('">', start)
  if (start < 0 || start !== html.lastIndexOf(policy) || end < 0 || end > html.indexOf('</head>') ||
      /connect-src/i.test(html.slice(start, end))) broken()
  html = html.replace(policy, policy + " connect-src 'self';")
  function marker(name) {
    const token = '<!--webshow:' + name + '-->'
    const start = html.indexOf(token)
    if (start < 0 || start !== html.lastIndexOf(token)) broken()
    return { start, end: start + token.length }
  }
  function region(name, parent, replacement) {
    const left = marker(name + '-start')
    const right = marker(name + '-end')
    const closingTag = '</' + parent + '>'
    const open = html.lastIndexOf('<' + parent, left.start)
    const close = html.indexOf(closingTag, open)
    if (open < 0 || left.end > right.start || right.end > close) broken()
    return { start: left.start, end: right.end, replacement }
  }

  const head = marker('live-head-slot')
  const comments = region('public-comments', 'head', '')
  const friends = region('public-friends', 'nav', '<a href="/#circle">朋友</a>')
  const edition = region('edition-label', 'footer', '账号版选刊。')
  if (head.end > html.indexOf('</head>')) broken()
  if (html.includes('/directory.css') || html.includes('/directory.js')) broken()
  const assets = '<link rel="stylesheet" href="/directory.css"><script defer src="/directory.js"></script>'
  let result = ''
  let cursor = 0
  for (const slot of [comments, { ...head, replacement: assets }, friends, edition]) {
    if (slot.start < cursor) broken()
    result += html.slice(cursor, slot.start) + slot.replacement
    cursor = slot.end
  }
  result += html.slice(cursor)
  if (result.includes('<!--webshow:') || result.includes('comments.js') || result.includes('community.html')) broken()
  return result
}

function staticFiles() {
  const files = new Map()
  function add(path, type, body, lab = false) {
    const contentType = textTypes.has(type) ? types[type] + '; charset=utf-8' : types[type]
    files.set(path, { type: contentType, body, lab, tag: '"' + digest(body) + '"' })
  }
  for (const name of readdirSync(here('public/'))) {
    if (!/^[\w-]+\.(html|css|js|svg|txt)$/.test(name)) continue
    add(name === 'index.html' ? '/' : '/' + name, name.split('.').pop(), readFileSync(here('public/' + name)))
  }
  if (!files.has('/')) throw new Error('正式服务前端文件不完整。')
  files.set('/github/callback', files.get('/'))
  for (const file of directoryFiles) {
    const type = file.split('.').pop()
    let body = textTypes.has(type)
      ? readFileSync(here('../showcase/' + file), 'utf8')
      : readFileSync(here('../showcase/' + file))
    if (type === 'html') body = adaptShowcaseHTML(file, body)
    add('/showcase/' + file, type, body)
  }
  for (const file of coverFiles()) {
    add('/showcase/' + file, 'webp', readFileSync(here('../showcase/' + file)))
  }
  add('/choices.js', 'js', readFileSync(here('../public/choices.js')))
  for (const site of catalog) add('/lab/' + site.id, 'html', renderSite(site, { broken: false }), true)
  return files
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

function serveCoverFile(req, res, filePath) {
  let body
  try {
    const stat = statSync(filePath)
    if (!stat.isFile() || stat.size <= 0 || stat.size > COVER_MAX_BYTES) fail(404, '页面不存在。')
    body = readFileSync(filePath)
  } catch (error) {
    if (error.status) throw error
    fail(404, '页面不存在。')
  }
  const tag = '"' + digest(body) + '"'
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Content-Type', types.webp)
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable')
  res.setHeader('ETag', tag)
  if (req.headers['if-none-match'] === tag) res.writeHead(304).end()
  else if (req.method === 'HEAD') res.writeHead(200).end()
  else res.end(body)
}

export async function start({ config = configFromEnv(), dir, probe, githubFetch, auto = true } = {}) {
  const assets = staticFiles()
  const storageDir = dir || dataRoot()
  const db = openDB(dir)
  const relay = config.relay
    ? await relayServer(dir).catch((error) => {
        db.close()
        throw error
      })
    : null
  const checks = createChecks(db, {
    enabled: config.enabled,
    probe: relay?.probe ?? probe,
    connected: relay?.connected,
  })
  const api = createAPI(db, checks, config, githubFetch, storageDir)
  let origin,
    closing = false
  const server = createServer(
    {
      requestTimeout: 20000,
      headersTimeout: 10000,
      maxHeaderSize: 16384,
      keepAliveTimeout: 5000,
      connectionsCheckingInterval: 3000,
    },
    async (req, res) => {
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      res.setHeader('Content-Security-Policy', csp)
      try {
        const host = req.headers.host
        const base = [origin, config.tunnel].find((item) => item && new URL(item).host === host)
        if (
          !base ||
          req.headersDistinct.host?.length !== 1 ||
          !req.url.startsWith('/') ||
          /^\/[\/\\]/.test(req.url)
        ) {
          fail(400, '无效的请求地址。')
        }
        const url = URL.parse(req.url, base)
        if (!url || url.origin !== base) fail(400, '无效的来源。')
        if (url.protocol === 'https:') {
          if (req.headers['x-forwarded-proto'] !== 'https') fail(400, '请使用 HTTPS 入口。')
          if (!isIP(url.hostname)) res.setHeader('Strict-Transport-Security', 'max-age=15552000')
        }
        if (!['GET', 'HEAD', 'POST'].includes(req.method)) fail(405, '不支持的请求方法。')
        const path = url.pathname
        if (path !== '/healthz') checkClock(db)
        if (path === '/healthz' || path === '/readyz') {
          const last = db.prepare("SELECT value FROM maintenance WHERE key='tick'").get()
          const healthy = !closing && (path === '/healthz' || !auto || last?.value > Date.now() - 150000)
          return json(res, healthy ? 200 : 503, { ok: healthy })
        }
        if (path.startsWith('/api/')) {
          const forwarded = req.headers['x-forwarded-for']
          const client =
            url.protocol === 'https:' && isIP(forwarded ?? '') ? forwarded : req.socket.remoteAddress
          const data = await api(req, res, url, client)
          return json(res, 200, data)
        }
        if (req.method === 'POST') fail(405, '不支持的请求方法。')
        const workCoverMatch = workCoverRoute.exec(path)
        if (workCoverMatch) {
          serveCoverFile(req, res, join(storageDir, 'covers', workCoverMatch[1]))
          return
        }
        const coverMatch = mediaCoverRoute.exec(path)
        if (coverMatch) {
          if (!config.coversDir) fail(404, '页面不存在。')
          serveCoverFile(req, res, join(config.coversDir, coverMatch[1]))
          return
        }
        const asset = assets.get(path)
        if (!asset) fail(404, '页面不存在。')
        if (asset.lab) res.setHeader('Content-Security-Policy', labCsp)
        res.setHeader('X-Frame-Options', asset.lab ? 'SAMEORIGIN' : 'DENY')
        res.setHeader('Content-Type', asset.type)
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('ETag', asset.tag)
        if (req.headers['if-none-match'] === asset.tag) res.writeHead(304).end()
        else res.end(asset.body)
      } catch (err) {
        const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500
        if (status === 500) console.error('request_failed', err.code || err.name)
        if (res.headersSent || res.destroyed) return
        if (status === 429) res.setHeader('Retry-After', '60')
        if (status === 413) res.setHeader('Connection', 'close')
        json(res, status, { error: status === 500 ? '操作未完成，请稍后重试。' : err.message })
      }
    }
  )
  server.maxConnections = 256
  server.maxRequestsPerSocket = 300
  server.setTimeout(30000)
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(config.port, '127.0.0.1', resolve)
    })
    origin = config.origin || 'http://127.0.0.1:' + server.address().port
    config.origin = origin
    if (auto) checks.start()
  } catch (error) {
    await relay?.close()
    db.close()
    throw error
  }
  async function stop() {
    if (closing) return
    closing = true
    await Promise.all([new Promise((resolve) => server.close(resolve)), checks.stop(), relay?.close()])
    db.close()
  }
  return { origin, port: server.address().port, stop, checks }
}

if (import.meta.main) {
  process.umask(0o077)
  const config = configFromEnv(process.env, process.argv.includes('--local'))
  const app = await start({ config })
  console.log('Webshow · ' + app.origin + ' · 外站访问' + (config.enabled ? '已启用' : '已关闭'))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void app.stop())
}
