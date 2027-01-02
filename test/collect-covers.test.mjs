import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import {
  coverFileName,
  extractCandidates,
  collectSiteCover,
  writeCoverIndex,
  runCoverBatch,
  createCoverSession,
} from '../scripts/collect-covers.mjs'

// Minimal zero-dependency valid PNG generator for test fixtures.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function makePng(width, height, rgb = [40, 120, 190]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: RGB
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const rowSize = 1 + width * 3
  const raw = Buffer.alloc(rowSize * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize
    raw[rowStart] = 0 // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3
      raw[idx] = (rgb[0] + ((x * 7 + y * 3) & 0x3f)) & 0xff
      raw[idx + 1] = (rgb[1] + ((x * 5) & 0x3f)) & 0xff
      raw[idx + 2] = (rgb[2] + ((y * 5) & 0x3f)) & 0xff
    }
  }
  const idat = deflateSync(raw)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function assertValidWebp(buf, maxBytes) {
  assert.ok(Buffer.isBuffer(buf), 'output should be a Buffer')
  assert.ok(buf.length >= 16, 'webp should be non-empty')
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF')
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP')
  assert.ok(buf.length <= maxBytes, `webp size ${buf.length} should be <= ${maxBytes}`)
}

async function startFixtureServer(t) {
  const ogBigPng = makePng(800, 450, [32, 108, 178])
  const ogTinyPng = makePng(120, 60, [180, 60, 60])
  const icon16Png = makePng(16, 16, [20, 20, 20])
  const xssSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <script>window.pwned=1</script>
    <rect width="128" height="128" rx="24" fill="#224466"/>
    <circle cx="64" cy="64" r="36" fill="#f5f2ea"/>
  </svg>`

  const hits = new Map()
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname
    hits.set(path, (hits.get(path) || 0) + 1)

    if (path === '/og-page') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head>
        <title>OG Demo</title>
        <meta property="og:image" content="/img/og-800x450.png">
        <meta name="theme-color" content="#335577">
      </head><body><h1>OG Page</h1></body></html>`)
      return
    }
    if (path === '/img/og-800x450.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(ogBigPng)
      return
    }
    if (path === '/logo-page') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head>
        <title>Logo Demo</title>
        <meta property="og:image" content="/img/og-120x60.png">
        <link rel="icon" type="image/svg+xml" href="/img/logo-xss.svg">
        <meta name="theme-color" content="#224466">
      </head><body><h1>Logo Page</h1></body></html>`)
      return
    }
    if (path === '/img/og-120x60.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(ogTinyPng)
      return
    }
    if (path === '/img/logo-xss.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
      res.end(xssSvg)
      return
    }
    if (path === '/shot-page') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head>
        <title>Rich Editorial Page</title>
        <link rel="icon" sizes="16x16" href="/img/icon-16.png">
        <style>
          body { margin: 0; font-family: Georgia, serif; background: #f5f2ea; color: #1f2428; }
          header { background: #1d3557; color: #fff; padding: 36px 48px; font-size: 42px; font-weight: bold; }
          main { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; padding: 40px 48px; }
          .card { background: #fff; border: 3px solid #2b2d42; padding: 28px; min-height: 220px; }
          .accent { background: #e63946; color: #fff; padding: 14px 20px; display: inline-block; font-size: 24px; }
        </style>
      </head><body>
        <header>WebShow Editorial Test Fixture</header>
        <main>
          <div class="card"><div class="accent">Interactive Canvas</div><p>Rich editorial typography and high-contrast layout blocks.</p></div>
          <div class="card" style="background:#264653;color:#f4a261;"><h2>Second Column</h2><p>Distinct visual contrast for screenshot verification.</p></div>
        </main>
      </body></html>`)
      return
    }
    if (path === '/img/icon-16.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(icon16Png)
      return
    }
    if (path === '/error-500') {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>500 Internal Server Error</title></head><body>Server Error</body></html>')
      return
    }
    if (path === '/blank-page') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Blank</title><style>html,body{margin:0;background:#fff;height:100%;}</style></head><body></body></html>')
      return
    }
    res.writeHead(404)
    res.end('Not Found')
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return { baseUrl: `http://127.0.0.1:${port}`, hits }
}

test('纯函数：coverFileName、extractCandidates 与 writeCoverIndex 契约校验', (t) => {
  const name = coverFileName('https://example.org/demo')
  assert.match(name, /^[a-f0-9]{16}\.webp$/)
  assert.equal(name, coverFileName('https://example.org/demo'))

  const html = `
    <head>
      <meta name="theme-color" content="#246">
      <meta name="twitter:image" content="/tw.png">
      <meta property="og:image" content="/og.png">
      <meta property="og:image:secure_url" content="/og-secure.png">
      <link rel="image_src" href="/legacy.png">
      <link rel="icon" sizes="32x32" href="/fav32.png">
      <link rel="apple-touch-icon" sizes="180x180" href="/apple.png">
      <link rel="icon" type="image/svg+xml" href="/mark.svg">
      <link rel="manifest" href="/site.webmanifest">
    </head>
  `
  const extracted = extractCandidates(html, 'https://site.example/sub/page.html')
  assert.equal(extracted.themeColor, '#224466')
  assert.deepEqual(extracted.og, [
    'https://site.example/og-secure.png',
    'https://site.example/og.png',
    'https://site.example/tw.png',
    'https://site.example/legacy.png',
  ])
  assert.equal(extracted.logos[0].url, 'https://site.example/mark.svg')
  assert.equal(extracted.logos[0].isSvg, true)
  assert.equal(extracted.logos[1].url, 'https://site.example/apple.png')
  assert.deepEqual(extracted.manifests, ['https://site.example/site.webmanifest'])

  const dir = mkdtempSync(join(tmpdir(), 'webshow-cover-idx-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.throws(
    () =>
      writeCoverIndex(join(dir, 'bad.js'), {
        varName: 'coversPicks',
        base: 'covers/',
        extBase: '',
        items: { 'https://a.test/': ['og', '0123456789abcdef.webp', '</script>', '2027-01-01'] },
      }),
    /forbidden HTML characters/
  )
})

test('三阶采集引擎：Tier 1 (og)、Tier 2 (logo + SVG XSS 消毒)、Tier 3 (shot) 与错误/白屏过滤', async (t) => {
  const { baseUrl } = await startFixtureServer(t)
  const workDir = mkdtempSync(join(tmpdir(), 'webshow-cover-tiers-'))
  t.after(() => rmSync(workDir, { recursive: true, force: true }))
  const outDir = join(workDir, 'covers')

  const session = await createCoverSession()
  t.after(() => session.close())

  // 1. Tier 1: og:image (800x450) -> 720x400 WebP <= 120 KiB
  const ogRes = await collectSiteCover(`${baseUrl}/og-page`, {
    outDir,
    allowUnsafeForTest: true,
    session,
    shotWaitMs: 150,
  })
  assert.equal(ogRes.ok, true)
  assert.equal(ogRes.kind, 'og')
  assert.equal(ogRes.width, 720)
  assert.equal(ogRes.height, 400)
  assert.match(ogRes.file, /^[a-f0-9]{16}\.webp$/)
  assertValidWebp(readFileSync(join(outDir, ogRes.file)), 120 * 1024)

  // 2. Tier 2: small og rejected (120x60) -> SVG logo rasterized to 256x256 WebP, XSS stripped
  const logoRes = await collectSiteCover(`${baseUrl}/logo-page`, {
    outDir,
    allowUnsafeForTest: true,
    session,
    shotWaitMs: 150,
  })
  assert.equal(logoRes.ok, true)
  assert.equal(logoRes.kind, 'logo')
  assert.equal(logoRes.width, 256)
  assert.equal(logoRes.height, 256)
  assert.equal(logoRes.bg, '#224466')
  const logoBuf = readFileSync(join(outDir, logoRes.file))
  assertValidWebp(logoBuf, 32 * 1024)
  assert.equal(logoBuf.includes('<script'), false, 'output must be binary WebP without <script>')
  assert.equal(logoBuf.includes('<svg'), false, 'output must not be raw SVG')

  // 3. Tier 3: no og + tiny 16x16 icon -> headless screenshot 720x400 WebP
  const shotRes = await collectSiteCover(`${baseUrl}/shot-page`, {
    outDir,
    allowUnsafeForTest: true,
    session,
    shotWaitMs: 150,
  })
  assert.equal(shotRes.ok, true)
  assert.equal(shotRes.kind, 'shot')
  assert.equal(shotRes.width, 720)
  assert.equal(shotRes.height, 400)
  assertValidWebp(readFileSync(join(outDir, shotRes.file)), 120 * 1024)

  // 4. Error 500 & blank white page rejected, no files written
  const errRes = await collectSiteCover(`${baseUrl}/error-500`, {
    outDir,
    allowUnsafeForTest: true,
    session,
    shotWaitMs: 150,
  })
  assert.equal(errRes.ok, false)
  assert.equal(existsSync(join(outDir, coverFileName(`${baseUrl}/error-500`))), false)

  const blankRes = await collectSiteCover(`${baseUrl}/blank-page`, {
    outDir,
    allowUnsafeForTest: true,
    session,
    shotWaitMs: 150,
  })
  assert.equal(blankRes.ok, false)
  assert.equal(existsSync(join(outDir, coverFileName(`${baseUrl}/blank-page`))), false)
})

test('SSRF 默认拦截：拒绝回环、元数据地址与 localhost 且不发起网络连接', async (t) => {
  const { baseUrl, hits } = await startFixtureServer(t)
  const blockedUrls = [
    `${baseUrl}/og-page`,
    'https://127.0.0.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://localhost/',
  ]
  for (const target of blockedUrls) {
    const res = await collectSiteCover(target)
    assert.equal(res.ok, false, `expected ${target} to be rejected`)
    assert.equal(res.blocked, true, `expected ${target} to be marked blocked`)
  }
  assert.equal(hits.size, 0, 'blocked requests must never reach local server')
})

test('增量缓存与索引格式：90 天内有效缓存跳过抓取，索引安全可解析且无 HTML 尖括号', async (t) => {
  const { baseUrl, hits } = await startFixtureServer(t)
  const workDir = mkdtempSync(join(tmpdir(), 'webshow-cover-batch-'))
  t.after(() => rmSync(workDir, { recursive: true, force: true }))
  const outDir = join(workDir, 'covers')
  const indexPath = join(workDir, 'covers-data.js')
  const reportPath = join(workDir, 'report.json')

  const urls = [`${baseUrl}/og-page`, `${baseUrl}/error-500`]

  // First run: 1 succeeded, 1 failed (not written to index)
  const first = await runCoverBatch(urls, {
    outDir,
    indexPath,
    varName: 'coversPicks',
    base: 'covers/',
    extBase: '',
    reportPath,
    allowUnsafeForTest: true,
    shotWaitMs: 150,
    captured: '2027-01-01',
    nowMs: Date.parse('2027-01-02T00:00:00+08:00'),
  })
  assert.equal(first.report.succeeded, 1)
  assert.equal(first.report.failed, 1)
  assert.equal(first.report.skipped, 0)
  assert.equal(first.report.hits.og, 1)

  const indexRaw = readFileSync(indexPath, 'utf8')
  assert.equal(indexRaw.includes('<'), false)
  assert.equal(indexRaw.includes('>'), false)
  assert.ok(indexRaw.startsWith('const coversPicks = '))
  const parsed = JSON.parse(indexRaw.replace(/^const coversPicks = /, ''))
  assert.equal(parsed.v, 1)
  assert.equal(parsed.base, 'covers/')
  assert.ok(parsed.items[`${baseUrl}/og-page`])
  assert.equal(parsed.items[`${baseUrl}/error-500`], undefined)

  // Second run within 90 days: valid entry should be skipped without hitting server
  hits.clear()
  const second = await runCoverBatch([`${baseUrl}/og-page`], {
    outDir,
    indexPath,
    varName: 'coversPicks',
    base: 'covers/',
    extBase: '',
    reportPath,
    allowUnsafeForTest: true,
    maxAge: 90,
    shotWaitMs: 150,
    captured: '2027-01-10',
    nowMs: Date.parse('2027-01-10T00:00:00+08:00'),
  })
  assert.equal(second.report.skipped, 1)
  assert.equal(second.report.processed, 0)
  assert.equal(hits.size, 0, 'cached entry must not trigger network requests')
})
