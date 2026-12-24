import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { chromium } from 'playwright'
import { catalog, demoFailures, sampleSubmission } from './catalog.mjs'
import { renderSite } from './sites.mjs'
import { createSubmissions } from './submissions.mjs'
import { sqliteSubmissions } from './submission-store.mjs'
import { samplingPage } from './sampling.mjs'
import { inspectWithRetry } from './inspection.mjs'
import { buildHTML } from './scripts/export-html.mjs'

const host = '127.0.0.1'
const appPort = Number(process.env.WEBSHOW_PORT ?? 4173)
const authorPort = Number(process.env.WEBSHOW_AUTHOR_PORT ?? 4174)
const interval = Number(process.env.WEBSHOW_SCAN_MS ?? 15000)
const dataDir = process.env.WEBSHOW_DATA_DIR ?? '.webshow'
mkdirSync(dataDir, { recursive: true })
const db = new DatabaseSync(join(dataDir, 'audit.sqlite'))
const samplePath = new URL(sampleSubmission.url).pathname
db.exec(`
  CREATE TABLE IF NOT EXISTS sites (
    id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 1,
    broken INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending',
    checked_at TEXT, checked_revision INTEGER, fingerprint TEXT, reason TEXT
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY, site_id TEXT NOT NULL, time TEXT NOT NULL,
    action TEXT NOT NULL, detail TEXT NOT NULL
  );
`)
const addSite = db.prepare('INSERT OR IGNORE INTO sites (id) VALUES (?)')
for (const site of catalog) addSite.run(site.id)
const getSite = db.prepare('SELECT * FROM sites WHERE id = ?')
const addEvent = db.prepare('INSERT INTO events (site_id, time, action, detail) VALUES (?, ?, ?, ?)')
const record = (id, action, detail) => addEvent.run(id, new Date().toISOString(), action, detail)
const snapshots = new Map()

function transaction(action) {
  db.exec('BEGIN')
  try {
    action()
    db.exec('COMMIT')
    snapshots.delete('/api/feed')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const checks = {
  orbit: async (page) => {
    await page.getByLabel('公转速度').focus({ timeout: 2000 })
    await page.keyboard.press('End')
    await page.getByText('2.0×', { exact: true }).waitFor({ timeout: 2000 })
  },
  notes: async (page) => {
    await page.getByRole('button', { name: '采样' }).click({ timeout: 2000 })
    await page.getByText('采样定理', { exact: true }).waitFor({ timeout: 2000 })
  },
  palette: async (page) => {
    await page.getByLabel('HEX 色值').fill('#34D399', { timeout: 2000 })
    await page.getByRole('button', { name: '转换' }).click({ timeout: 2000 })
    await page.getByText('rgb(52, 211, 153)', { exact: true }).waitFor({ timeout: 2000 })
  },
  lights: async (page) => {
    await page.getByRole('button', { name: '第 1 扇窗' }).click({ timeout: 2000 })
    await page.getByText('已点亮 1 扇窗', { exact: true }).waitFor({ timeout: 2000 })
  },
  aspect: async (page) => {
    await page.getByLabel('宽度（像素）').fill('1200', { timeout: 2000 })
    await page.getByRole('button', { name: '4:3', exact: true }).click({ timeout: 2000 })
    await page.getByText('1200 × 900 px', { exact: true }).waitFor({ timeout: 2000 })
  },
}

let browser
async function getBrowser() {
  if (browser?.isConnected()) return browser
  const options = process.env.WEBSHOW_BROWSER_CHANNEL
    ? { channel: process.env.WEBSHOW_BROWSER_CHANNEL }
    : {}
  // The server owns shutdown so a signal also closes both HTTP listeners.
  browser = await chromium.launch({ ...options, handleSIGTERM: false, handleSIGINT: false })
  return browser
}

async function checkPage(page, site) {
  const url = authorOrigin + '/' + site.id
  const response = await page.goto(url, {
    waitUntil: 'domcontentloaded', timeout: 5000,
  }).catch(() => null)
  if (!response?.ok()) return { http: response?.status() ?? 0 }
  const observedRevision = Number(response.headers()['x-webshow-revision'])
  let fingerprint = null
  let issue = null
  try {
    if (page.url() !== url) throw new Error('原站地址发生变化')
    const main = page.locator('main')
    const body = await main.innerText({ timeout: 2000 })
    if (!body.trim()) throw new Error('页面主体为空')
    const normalized = body.replace(/\s+/g, ' ').trim()
    fingerprint = createHash('sha256').update(normalized).digest('hex').slice(0, 12)
    await checks[site.id](page)
  } catch {
    issue = fingerprint ? `核心功能未通过：${site.task}` : '原站无法读取或页面主体未正常加载。'
  }
  return { observedRevision, fingerprint, issue }
}

async function inspect(context, site, transientId) {
  const page = await context.newPage()
  const start = getSite.get(site.id)
  let result
  try {
    if (site.id === transientId) {
      // Only the inspector sees the one-off outage. Visitors keep using the original page.
      await page.route(authorOrigin + '/' + site.id, (route) => route.fulfill({
        status: 503, contentType: 'text/plain', body: 'Temporarily unavailable',
      }), { times: 1 })
    }
    result = await inspectWithRetry(() => checkPage(page, site))
  } finally {
    await page.close()
  }
  const { observedRevision, fingerprint = null, issue, retry } = result
  const latest = getSite.get(site.id)
  if (start.revision !== latest.revision || (observedRevision && observedRevision !== latest.revision)) return
  let status = 'active'
  if (issue) status = 'paused'
  else if (['paused', 'ready'].includes(latest.status)) status = 'ready'
  transaction(() => {
    db.prepare(`UPDATE sites SET status = ?, checked_at = ?, checked_revision = ?,
      fingerprint = ?, reason = ? WHERE id = ?`)
      .run(status, new Date().toISOString(), latest.revision, fingerprint, issue, site.id)
    if (retry || status !== latest.status || latest.checked_revision !== latest.revision || fingerprint !== latest.fingerprint || issue !== latest.reason) {
      const labels = { active: retry ? '重试通过' : '检查通过', paused: '暂停分发', ready: '复检通过' }
      record(site.id, labels[status], `版本 ${latest.revision} · ${retry}${issue ?? '核心功能通过。'}`)
    }
  })
}

let running
function scan(transientId) {
  running ??= (async () => {
    const context = await (await getBrowser()).newContext({
      viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: false,
    })
    try {
      await context.route('**/*', (route) => {
        const target = new URL(route.request().url())
        const approved = target.origin === authorOrigin && catalog.some(({ id }) => target.pathname === `/${id}`)
        return approved ? route.continue() : route.abort()
      })
      // Use a small fixed pool. A slow site should not block every other inspection.
      const pending = catalog.values()
      async function worker() {
        for (const site of pending) await inspect(context, site, transientId)
      }
      const results = await Promise.allSettled(Array.from({ length: 3 }, worker))
      const failure = results.find((result) => result.status === 'rejected')
      if (failure) throw failure.reason
    } finally {
      await context.close()
    }
  })().finally(() => { running = undefined })
  return running
}

function send(res, status, value, type = 'application/json; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers })
  res.end(type.startsWith('application/json') ? JSON.stringify(value) : value)
}

// Cache only in this process. The browser holds the last response in memory
// and asks for changed content, including after a server restart.
function poll(req, res, path, read) {
  let snapshot = snapshots.get(path)
  if (!snapshot) {
    const body = JSON.stringify(read())
    const tag = '"' + createHash('sha256').update(body).digest('base64url') + '"'
    snapshot = { body, tag }
    // Audit timestamps and the in-progress flag change during each inspection.
    if (path !== '/api/audit') snapshots.set(path, snapshot)
  }
  const current = req.headers['if-none-match'] === snapshot.tag
  res.writeHead(current ? 304 : 200, {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ETag: snapshot.tag,
  })
  res.end(current ? undefined : snapshot.body)
}

function list() {
  return catalog.map((site) => ({
    ...site, ...getSite.get(site.id), url: `${authorOrigin}/${site.id}`,
  }))
}

async function readJSON(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw Object.assign(new Error('请提交 JSON 数据。'), { status: 415 })
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16384) throw Object.assign(new Error('投稿内容过长。'), { status: 413 })
    chunks.push(chunk)
  }
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    return JSON.parse(decoder.decode(Buffer.concat(chunks)))
  } catch {
    throw Object.assign(new Error('投稿格式有误，请使用 UTF-8 编码的 JSON。'), { status: 400 })
  }
}

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/studio.js', ['studio.js', 'text/javascript']],
  ['/studio.css', ['studio.css', 'text/css']],
  ['/style.css', ['style.css', 'text/css']],
])
const app = createServer(async (req, res) => {
  const requestURL = URL.parse(req.url, appOrigin)
  if (!requestURL || requestURL.origin !== appOrigin) return send(res, 400, { error: '网页地址无效。' })
  const { pathname: path, searchParams } = requestURL
  if (req.method === 'GET' && path === '/Webshow.html') {
    try {
      return send(res, 200, await buildHTML(), 'text/html; charset=utf-8', {
        'Content-Disposition': 'attachment; filename="Webshow.html"',
      })
    } catch (error) {
      console.error(error)
      return send(res, 500, '生成离线版失败，请检查构建日志。', 'text/plain; charset=utf-8')
    }
  }
  if (req.method === 'GET' && files.has(path)) {
    const [file, type] = files.get(path)
    send(res, 200, readFileSync(new URL(`./public/${file}`, import.meta.url)), `${type}; charset=utf-8`, {
      'Content-Security-Policy': `default-src 'self'; frame-src ${authorOrigin}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
    })
    return
  }
  if (req.method === 'GET' && path === '/api/feed') {
    return poll(req, res, path, () => {
      const sites = list().filter(({ status }) => status === 'active')
        .map(({ broken, revision, checked_at, checked_revision, fingerprint, reason, ...site }) =>
          ({ ...site, version: checked_revision, previewVersion: revision }))
      return { sites: [...sites, ...submissions.feed()] }
    })
  }
  if (req.method === 'GET' && path === '/api/audit') {
    return poll(req, res, path, () => ({
      sites: list(), demos: demoFailures, interval, running: Boolean(running),
      events: db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 30').all(),
    }))
  }
  if (req.method === 'GET' && path === '/api/submissions') {
    return poll(req, res, path, () => submissions.request(path, 'GET'))
  }
  if (req.method !== 'POST') {
    send(res, 404, { error: '页面不存在。' })
    return
  }
  if (req.headers.origin !== appOrigin) {
    send(res, 403, { error: '请从本地 Webshow 页面执行此操作。' })
    return
  }
  try {
    if (path === '/api/submissions' || path.startsWith('/api/submissions/')) {
      const result = submissions.request(path, 'POST', await readJSON(req))
      if (result.item && !result.duplicate) {
        snapshots.delete('/api/submissions')
        snapshots.delete('/api/feed')
      }
      send(res, path === '/api/submissions' ? 201 : 200, result)
      return
    }
    const update = path.match(/^\/api\/demo\/([\w-]+)\/(break|fix|transient)$/)
    const restore = path.match(/^\/api\/audit\/([\w-]+)\/restore$/)
    if (path === '/api/audit/scan') {
      await scan()
    } else if (update && Object.hasOwn(demoFailures, update[1])) {
      const [, id, action] = update
      if (action === 'transient') {
        if (running) return send(res, 409, { error: '请等待本轮巡检结束后再模拟断连。' })
        await scan(id)
        return send(res, 200, { ok: true })
      }
      const broken = Number(action === 'break')
      const previous = getSite.get(id)
      if (previous.broken !== broken) transaction(() => {
        db.prepare(`UPDATE sites SET broken = ?, revision = revision + 1,
          status = CASE WHEN status = 'ready' THEN 'paused' ELSE status END WHERE id = ?`).run(broken, id)
        record(id, '作者更新原站', `版本 ${previous.revision + 1} · 等待巡检`)
      })
    } else if (restore && catalog.some(({ id }) => id === restore[1])) {
      const site = getSite.get(restore[1])
      if (searchParams.get('revision') !== String(site.revision)) {
        send(res, 409, { error: '原站版本已变化，请核对最新复检记录后再确认。' })
        return
      }
      if (site.status !== 'ready' || site.checked_revision !== site.revision) {
        send(res, 409, { error: '当前版本还未通过复检。' })
        return
      }
      transaction(() => {
        db.prepare("UPDATE sites SET status = 'active' WHERE id = ?").run(site.id)
        record(site.id, '恢复分发', `审核员确认版本 ${site.revision}，重新进入推荐。`)
      })
    } else {
      send(res, 404, { error: '操作不存在。' })
      return
    }
    send(res, 200, { ok: true })
  } catch (error) {
    if (error.status >= 400 && error.status < 500) {
      send(res, error.status, { error: error.message })
      return
    }
    console.error(error)
    send(res, 503, { error: '巡检暂时不可用。请确认 Playwright 浏览器已安装，随后重试。' })
  }
})

const authors = createServer((req, res) => {
  const site = catalog.find(({ id }) => req.url === `/${id}`)
  if (req.method !== 'GET' || (!site && req.url !== samplePath)) return send(res, 404, 'Not found', 'text/plain')
  const state = site ? getSite.get(site.id) : { revision: 1 }
  send(res, 200, site ? renderSite(site, state) : samplingPage, 'text/html; charset=utf-8', {
    'X-Webshow-Revision': String(state.revision),
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors ${appOrigin}; base-uri 'none'; form-action 'none'`,
  })
})

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve(`http://${host}:${server.address().port}`))
  })
}
const authorOrigin = await listen(authors, authorPort)
const submissions = createSubmissions(sqliteSubmissions(db), { ...sampleSubmission, preview: authorOrigin + samplePath })
const appOrigin = await listen(app, appPort)
console.log(`Webshow ${appOrigin} · demo origins ${authorOrigin}`)
process.send?.({ appPort: app.address().port, authorPort: authors.address().port })
const autoScan = () => scan().catch((error) => console.error('巡检失败', error.message))
void autoScan()
const timer = interval > 0 ? setInterval(autoScan, interval).unref() : null

async function shutdown() {
  process.off('SIGTERM', shutdown)
  process.off('SIGINT', shutdown)
  clearInterval(timer)
  await new Promise((resolve) => app.close(resolve))
  await running?.catch(() => {})
  await new Promise((resolve) => authors.close(resolve))
  await browser?.close()
  db.close()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
