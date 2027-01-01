// Offline three-tier cover collector & headless screenshot fallback engine.
// Zero extra npm dependencies: uses Node.js 24 built-ins + repo's existing playwright.
import { createHash } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { chromium } from 'playwright'
import { externalURL, publicAddress } from '../live/probe.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const DEFAULT_BG = '#f5f2ea'
const MAX_REDIRECTS = 3
const LIMIT_HTML = 512 * 1024
const LIMIT_MANIFEST = 64 * 1024
const LIMIT_IMAGE = 4 * 1024 * 1024
const MAX_OG_BYTES = 120 * 1024
const TARGET_OG_BYTES = 80 * 1024
const MAX_LOGO_BYTES = 32 * 1024
const TARGET_SHOT_BYTES = 85 * 1024
const MAX_SHOT_BYTES = 120 * 1024
const DEFAULT_TIMEOUT_MS = 8000
const DEFAULT_SHOT_TIMEOUT_MS = 10000
const DEFAULT_SHOT_WAIT_MS = 1800
const DAY_MS = 86400 * 1000
const COVER_FILE_RE = /^[a-f0-9]{16}\.webp$/
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const ERROR_TITLE_RE =
  /\b(?:just a moment|access denied|403 forbidden|404 not found|500 internal server|502 bad gateway|503 service|504 gateway|attention required|ddos-guard|bot verification|verify you are human)\b/i

export function coverFileName(url) {
  return createHash('sha256').update(String(url)).digest('hex').slice(0, 16) + '.webp'
}

function decodeHtmlEntities(str) {
  return String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
}

function parseAttributes(tagText) {
  const attrs = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match
  while ((match = re.exec(tagText))) {
    const name = match[1].toLowerCase()
    const raw = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[name] = decodeHtmlEntities(raw.trim())
  }
  return attrs
}

function normalizeThemeColor(raw) {
  if (typeof raw !== 'string') return null
  const val = raw.trim().toLowerCase()
  const hex6 = val.match(/^#([0-9a-f]{6})$/)
  if (hex6) return `#${hex6[1]}`
  const hex3 = val.match(/^#([0-9a-f]{3})$/)
  if (hex3) {
    const [r, g, b] = hex3[1]
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return null
}

function resolveCandidateUrl(rawHref, pageUrl) {
  if (!rawHref || typeof rawHref !== 'string') return null
  const trimmed = rawHref.trim()
  if (!trimmed || /^(?:data:|javascript:|mailto:|blob:)/i.test(trimmed)) return null
  try {
    const resolved = new URL(trimmed, pageUrl)
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null
    return resolved.href
  } catch {
    return null
  }
}

function parseMaxIconSize(sizesAttr) {
  if (!sizesAttr || typeof sizesAttr !== 'string') return 0
  if (/\bany\b/i.test(sizesAttr)) return 512
  let best = 0
  for (const token of sizesAttr.split(/\s+/)) {
    const m = token.match(/^(\d+)[xX](\d+)$/)
    if (!m) continue
    const dim = Math.min(Number(m[1]), Number(m[2]))
    if (Number.isFinite(dim) && dim > best) best = dim
  }
  return best
}

function looksLikeSvgUrl(url) {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.svg')
  } catch {
    return false
  }
}

export function extractCandidates(html, pageUrl) {
  const cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')

  const ogBuckets = {
    ogSecure: [],
    ogImage: [],
    twitterImage: [],
    twitterSrc: [],
    imageSrc: [],
  }
  const logoMap = new Map()
  const manifests = []
  let themeColor = null

  function addLogo(url, score, isSvg) {
    const prev = logoMap.get(url)
    if (!prev || score > prev.score || (score === prev.score && isSvg && !prev.isSvg)) {
      logoMap.set(url, { url, score, isSvg: Boolean(isSvg) })
    }
  }

  const tagRe = /<(meta|link)\b([^>]*?)\/?>/gi
  let m
  while ((m = tagRe.exec(cleaned))) {
    const tag = m[1].toLowerCase()
    const attrs = parseAttributes(m[2])

    if (tag === 'meta') {
      const prop = (attrs.property || '').toLowerCase()
      const name = (attrs.name || '').toLowerCase()
      const content = attrs.content || ''

      if (name === 'theme-color' && !themeColor) {
        themeColor = normalizeThemeColor(content)
      }
      if (prop === 'og:image:secure_url') {
        const u = resolveCandidateUrl(content, pageUrl)
        if (u) ogBuckets.ogSecure.push(u)
      } else if (prop === 'og:image') {
        const u = resolveCandidateUrl(content, pageUrl)
        if (u) ogBuckets.ogImage.push(u)
      } else if (name === 'twitter:image' || prop === 'twitter:image') {
        const u = resolveCandidateUrl(content, pageUrl)
        if (u) ogBuckets.twitterImage.push(u)
      } else if (name === 'twitter:image:src' || prop === 'twitter:image:src') {
        const u = resolveCandidateUrl(content, pageUrl)
        if (u) ogBuckets.twitterSrc.push(u)
      }
      continue
    }

    // <link>
    const relTokens = (attrs.rel || '').toLowerCase().split(/\s+/).filter(Boolean)
    const href = resolveCandidateUrl(attrs.href, pageUrl)
    if (!href || !relTokens.length) continue

    if (relTokens.includes('image_src')) {
      ogBuckets.imageSrc.push(href)
    }
    if (relTokens.includes('manifest')) {
      if (!manifests.includes(href)) manifests.push(href)
    }

    const type = (attrs.type || '').toLowerCase()
    const sizes = parseMaxIconSize(attrs.sizes)
    const isSvg = type === 'image/svg+xml' || looksLikeSvgUrl(href)

    if (relTokens.includes('apple-touch-icon') || relTokens.includes('apple-touch-icon-precomposed')) {
      const score = sizes > 0 ? sizes + 80 : 220
      addLogo(href, score, isSvg)
    } else if (relTokens.includes('icon')) {
      if (isSvg) {
        addLogo(href, 320, true)
      } else {
        const score = sizes > 0 ? sizes : 48
        addLogo(href, score, false)
      }
    }
  }

  const og = []
  const ogSeen = new Set()
  for (const list of [
    ogBuckets.ogSecure,
    ogBuckets.ogImage,
    ogBuckets.twitterImage,
    ogBuckets.twitterSrc,
    ogBuckets.imageSrc,
  ]) {
    for (const u of list) {
      if (!ogSeen.has(u)) {
        ogSeen.add(u)
        og.push(u)
      }
    }
  }

  const logos = [...logoMap.values()].sort((a, b) => b.score - a.score)
  return { og, logos, manifests, themeColor }
}

function validateUrlPolicy(rawUrl, allowUnsafeForTest = false) {
  if (allowUnsafeForTest) {
    const parsed = URL.parse(rawUrl)
    if (
      parsed &&
      parsed.protocol === 'http:' &&
      parsed.hostname === '127.0.0.1' &&
      !parsed.username &&
      !parsed.password
    ) {
      return { url: parsed, isLocalTest: true }
    }
    return null
  }
  const parsed = externalURL(rawUrl)
  if (!parsed) return null
  return { url: parsed, isLocalTest: false }
}

async function resolvePublicIPv4(hostname) {
  const answers = await lookup(hostname, { family: 4, all: true })
  const addresses = answers.map((a) => a.address)
  if (!addresses.length || !addresses.every(publicAddress)) return null
  return addresses[0]
}

function rawHttpGet({ url, ip, isLocalTest, limit, timeoutMs, accept }) {
  return new Promise((resolvePromise, reject) => {
    const reqFn = isLocalTest ? httpRequest : httpsRequest
    const reqOptions = isLocalTest
      ? {
          host: '127.0.0.1',
          port: url.port ? Number(url.port) : 80,
          path: url.pathname + url.search,
          method: 'GET',
          agent: false,
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            Host: url.host,
            Accept: accept,
            'Accept-Encoding': 'identity',
            'User-Agent': 'Webshow-CoverCollector/1.0',
          },
        }
      : {
          host: ip,
          family: 4,
          port: 443,
          path: url.pathname + url.search,
          servername: url.hostname,
          method: 'GET',
          agent: false,
          rejectUnauthorized: true,
          maxHeaderSize: 16384,
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            Host: url.hostname,
            Accept: accept,
            'Accept-Encoding': 'identity',
            'User-Agent': 'Webshow-CoverCollector/1.0',
          },
        }

    const req = reqFn(reqOptions, (res) => {
      const status = res.statusCode || 0
      const location = res.headers.location
      const contentType = (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase()

      if (status >= 300 && status < 400 && location) {
        res.destroy()
        resolvePromise({ redirect: location, status })
        return
      }

      if (status !== 200) {
        res.destroy()
        resolvePromise({ status, contentType, body: null })
        return
      }

      const declared = Number(res.headers['content-length'])
      if (Number.isFinite(declared) && declared > limit) {
        res.destroy()
        resolvePromise({ status, contentType, body: null, tooLarge: true })
        return
      }

      let size = 0
      const chunks = []
      let settled = false
      res.on('data', (chunk) => {
        if (settled) return
        size += chunk.length
        if (size > limit) {
          settled = true
          res.destroy()
          resolvePromise({ status, contentType, body: null, tooLarge: true })
          return
        }
        chunks.push(chunk)
      })
      res.on('error', (err) => {
        if (!settled) {
          settled = true
          reject(err)
        }
      })
      res.on('end', () => {
        if (!settled) {
          settled = true
          resolvePromise({ status, contentType, body: Buffer.concat(chunks) })
        }
      })
    })
    req.on('error', reject)
    req.end()
  })
}

async function safeFetch(rawUrl, { limit, timeoutMs = DEFAULT_TIMEOUT_MS, accept = '*/*', allowUnsafeForTest = false }) {
  let current = rawUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = validateUrlPolicy(current, allowUnsafeForTest)
    if (!validated) return { ok: false, blocked: true, reason: 'blocked_url' }

    let ip = '127.0.0.1'
    if (!validated.isLocalTest) {
      try {
        ip = await resolvePublicIPv4(validated.url.hostname)
      } catch {
        return { ok: false, reason: 'dns_error' }
      }
      if (!ip) return { ok: false, blocked: true, reason: 'blocked_ip' }
    }

    let res
    try {
      res = await rawHttpGet({
        url: validated.url,
        ip,
        isLocalTest: validated.isLocalTest,
        limit,
        timeoutMs,
        accept,
      })
    } catch {
      return { ok: false, reason: 'network_error' }
    }

    if (res.redirect) {
      if (hop === MAX_REDIRECTS) return { ok: false, reason: 'too_many_redirects' }
      try {
        current = new URL(res.redirect, validated.url).href
      } catch {
        return { ok: false, reason: 'invalid_redirect' }
      }
      continue
    }

    if (res.tooLarge) return { ok: false, reason: 'too_large' }
    if (res.status !== 200 || !res.body) return { ok: false, status: res.status, reason: `http_${res.status}` }
    return { ok: true, status: res.status, contentType: res.contentType, body: res.body, finalUrl: validated.url.href }
  }
  return { ok: false, reason: 'too_many_redirects' }
}

function sniffImageMime(buf, contentType = '') {
  if (!buf || buf.length < 4) return null
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  // GIF
  if (buf.subarray(0, 6).toString('ascii').startsWith('GIF8')) return 'image/gif'
  // WEBP
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp'
  }
  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp'
  // ICO
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon'
  // AVIF / ISOBMFF
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii')
    if (brand === 'avif' || brand === 'avis') return 'image/avif'
  }
  // SVG (text sniff)
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trimStart()
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && /<svg[\s>]/i.test(head))) {
    return 'image/svg+xml'
  }
  if (contentType === 'image/svg+xml' && /<svg[\s>]/i.test(head)) return 'image/svg+xml'
  return null
}

function isValidWebpBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 16 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
}

export async function createCoverSession() {
  const browser = await chromium.launch({
    channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined,
  })
  const sandboxContext = await browser.newContext({
    viewport: { width: 800, height: 600 },
    acceptDownloads: false,
  })
  const sandboxPage = await sandboxContext.newPage()
  await sandboxPage.route('**/*', (route) => route.abort())
  await sandboxPage.goto('about:blank')
  return {
    browser,
    sandboxContext,
    sandboxPage,
    async close() {
      await sandboxContext.close().catch(() => {})
      await browser.close().catch(() => {})
    },
  }
}

async function encodeInSandbox(sandboxPage, { dataUrl, mode, isSvg = false }) {
  const result = await sandboxPage.evaluate(
    async ({ dataUrl: src, mode: m, isSvg: svgFlag }) => {
      const img = new Image()
      await new Promise((resolveImg, rejectImg) => {
        img.onload = () => resolveImg()
        img.onerror = () => rejectImg(new Error('image_decode_failed'))
        img.src = src
      })
      const nw = img.naturalWidth || 0
      const nh = img.naturalHeight || 0
      if (!nw || !nh) return { ok: false, reason: 'zero_dimensions' }

      if (m === 'og') {
        const ratio = nw / nh
        if (nw < 400 || nh < 200 || ratio < 0.7 || ratio > 3.5) {
          return { ok: false, reason: 'og_dimensions_rejected', nw, nh }
        }
        const W = 720
        const H = 400
        const canvas = document.createElement('canvas')
        canvas.width = W
        canvas.height = H
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#f5f2ea'
        ctx.fillRect(0, 0, W, H)
        const scale = Math.max(W / nw, H / nh)
        const dw = nw * scale
        const dh = nh * scale
        const dx = (W - dw) / 2
        const dy = (H - dh) / 2
        ctx.drawImage(img, dx, dy, dw, dh)
        const q80 = canvas.toDataURL('image/webp', 0.8)
        const q68 = canvas.toDataURL('image/webp', 0.68)
        return { ok: true, width: W, height: H, primary: q80, fallback: q68 }
      }

      if (m === 'logo') {
        if (!svgFlag && (nw < 64 || nh < 64)) {
          return { ok: false, reason: 'logo_too_small', nw, nh }
        }
        const S = 256
        const MAX_INNER = 208
        const canvas = document.createElement('canvas')
        canvas.width = S
        canvas.height = S
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, S, S)
        const scale = MAX_INNER / Math.max(nw, nh)
        const dw = Math.max(1, Math.round(nw * scale))
        const dh = Math.max(1, Math.round(nh * scale))
        const dx = Math.round((S - dw) / 2)
        const dy = Math.round((S - dh) / 2)
        ctx.drawImage(img, dx, dy, dw, dh)
        const q85 = canvas.toDataURL('image/webp', 0.85)
        const q72 = canvas.toDataURL('image/webp', 0.72)
        return { ok: true, width: S, height: S, primary: q85, fallback: q72 }
      }

      if (m === 'shot') {
        const W = 720
        const H = 400
        const canvas = document.createElement('canvas')
        canvas.width = W
        canvas.height = H
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, W, H)
        const scale = Math.max(W / nw, H / nh)
        const dw = nw * scale
        const dh = nh * scale
        const dx = (W - dw) / 2
        const dy = 0 // top-aligned to avoid clipping header navigation
        ctx.drawImage(img, dx, dy, dw, dh)

        // Grid pixel variance check to reject blank / solid-color dead pages
        const pixels = ctx.getImageData(0, 0, W, H).data
        let count = 0
        let sumR = 0
        let sumG = 0
        let sumB = 0
        let sumR2 = 0
        let sumG2 = 0
        let sumB2 = 0
        const buckets = new Set()
        for (let y = 8; y < H; y += 16) {
          for (let x = 8; x < W; x += 16) {
            const idx = (y * W + x) * 4
            const r = pixels[idx]
            const g = pixels[idx + 1]
            const b = pixels[idx + 2]
            sumR += r
            sumG += g
            sumB += b
            sumR2 += r * r
            sumG2 += g * g
            sumB2 += b * b
            buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4))
            count++
          }
        }
        const stdR = Math.sqrt(Math.max(0, sumR2 / count - (sumR / count) ** 2))
        const stdG = Math.sqrt(Math.max(0, sumG2 / count - (sumG / count) ** 2))
        const stdB = Math.sqrt(Math.max(0, sumB2 / count - (sumB / count) ** 2))
        const maxStd = Math.max(stdR, stdG, stdB)
        if (maxStd < 4 && buckets.size < 3) {
          return { ok: false, reason: 'blank_screenshot', maxStd, buckets: buckets.size }
        }

        const q78 = canvas.toDataURL('image/webp', 0.78)
        const q65 = canvas.toDataURL('image/webp', 0.65)
        return { ok: true, width: W, height: H, primary: q78, fallback: q65 }
      }

      return { ok: false, reason: 'unknown_mode' }
    },
    { dataUrl, mode, isSvg }
  ).catch(() => ({ ok: false, reason: 'sandbox_eval_failed' }))

  if (!result || !result.ok) return result || { ok: false, reason: 'encode_failed' }

  function decodeDataUrl(str) {
    if (typeof str !== 'string' || !str.startsWith('data:image/webp;base64,')) return null
    return Buffer.from(str.slice('data:image/webp;base64,'.length), 'base64')
  }

  const primaryBuf = decodeDataUrl(result.primary)
  const fallbackBuf = decodeDataUrl(result.fallback)
  if (!isValidWebpBuffer(primaryBuf)) return { ok: false, reason: 'invalid_webp_output' }

  let chosen = primaryBuf
  if (mode === 'og') {
    if (chosen.length > TARGET_OG_BYTES && isValidWebpBuffer(fallbackBuf)) chosen = fallbackBuf
    if (chosen.length > MAX_OG_BYTES) return { ok: false, reason: 'webp_too_large' }
  } else if (mode === 'logo') {
    if (chosen.length > MAX_LOGO_BYTES && isValidWebpBuffer(fallbackBuf)) chosen = fallbackBuf
    if (chosen.length > MAX_LOGO_BYTES) return { ok: false, reason: 'webp_too_large' }
  } else if (mode === 'shot') {
    if (chosen.length > TARGET_SHOT_BYTES && isValidWebpBuffer(fallbackBuf)) chosen = fallbackBuf
    if (chosen.length > MAX_SHOT_BYTES) return { ok: false, reason: 'webp_too_large' }
  }

  return { ok: true, buffer: chosen, width: result.width, height: result.height }
}

async function fetchManifestLogos(manifestUrls, { timeoutMs, allowUnsafeForTest }) {
  const extra = []
  for (const manifestUrl of manifestUrls.slice(0, 2)) {
    const res = await safeFetch(manifestUrl, {
      limit: LIMIT_MANIFEST,
      timeoutMs,
      accept: 'application/manifest+json, application/json, */*',
      allowUnsafeForTest,
    })
    if (!res.ok) continue
    try {
      const json = JSON.parse(res.body.toString('utf8'))
      if (!Array.isArray(json.icons)) continue
      for (const icon of json.icons) {
        if (!icon || typeof icon.src !== 'string') continue
        const u = resolveCandidateUrl(icon.src, res.finalUrl || manifestUrl)
        if (!u) continue
        const type = String(icon.type || '').toLowerCase()
        const isSvg = type === 'image/svg+xml' || looksLikeSvgUrl(u)
        const size = parseMaxIconSize(icon.sizes)
        const score = isSvg ? 310 : size > 0 ? size + 40 : 64
        extra.push({ url: u, score, isSvg })
      }
    } catch {
      // Ignore malformed manifest JSON
    }
  }
  return extra
}

async function captureScreenshotTier(url, session, { allowUnsafeForTest, shotTimeoutMs, shotWaitMs }) {
  const targetParsed = URL.parse(url)
  if (!targetParsed) return { ok: false, reason: 'invalid_url' }

  const dnsCache = new Map()
  async function isAllowedSubrequest(rawReqUrl) {
    const parsed = URL.parse(rawReqUrl)
    if (!parsed) return false
    if (parsed.protocol === 'data:' || parsed.protocol === 'blob:' || parsed.protocol === 'about:') {
      return true
    }
    if (allowUnsafeForTest) {
      return parsed.origin === targetParsed.origin && parsed.hostname === '127.0.0.1'
    }
    if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password) {
      return false
    }
    if (!externalURL(parsed.origin + '/')) return false
    const host = parsed.hostname
    if (dnsCache.has(host)) return dnsCache.get(host)
    try {
      const ip = await resolvePublicIPv4(host)
      const ok = Boolean(ip)
      dnsCache.set(host, ok)
      return ok
    } catch {
      dnsCache.set(host, false)
      return false
    }
  }

  const context = await session.browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    acceptDownloads: false,
  })
  try {
    await context.route('**/*', async (route) => {
      const allowed = await isAllowedSubrequest(route.request().url())
      if (allowed) await route.continue().catch(() => {})
      else await route.abort().catch(() => {})
    })
    const page = await context.newPage()
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: shotTimeoutMs }).catch(() => null)
    if (!response) return { ok: false, reason: 'shot_navigation_failed' }
    if (response.status() >= 400) return { ok: false, reason: `shot_http_${response.status()}` }

    if (shotWaitMs > 0) {
      await page.waitForTimeout(Math.min(shotWaitMs, 1800))
    }

    const title = await page.title().catch(() => '')
    if (ERROR_TITLE_RE.test(title)) {
      return { ok: false, reason: 'shot_error_page_title' }
    }

    const pngBuf = await page.screenshot({ type: 'png', fullPage: false }).catch(() => null)
    if (!pngBuf || pngBuf.length < 100) return { ok: false, reason: 'shot_capture_failed' }

    const dataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`
    return await encodeInSandbox(session.sandboxPage, { dataUrl, mode: 'shot' })
  } finally {
    await context.close().catch(() => {})
  }
}

function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    writeFileSync(tmpPath, content)
    renameSync(tmpPath, filePath)
  } catch (err) {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath)
    } catch {}
    throw err
  }
}

function todayDateString() {
  const now = new Date()
  const shanghai = new Date(now.getTime() + 8 * 3600 * 1000)
  return shanghai.toISOString().slice(0, 10)
}

export async function collectSiteCover(url, options = {}) {
  const {
    outDir,
    allowUnsafeForTest = false,
    session: externalSession = null,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    shotTimeoutMs = DEFAULT_SHOT_TIMEOUT_MS,
    shotWaitMs = DEFAULT_SHOT_WAIT_MS,
    captured = todayDateString(),
  } = options

  // Mandatory upfront SSRF check before any network or browser activity.
  const initialValidation = validateUrlPolicy(url, allowUnsafeForTest)
  if (!initialValidation) {
    return { ok: false, blocked: true, reason: 'blocked_url' }
  }

  // Fetch target HTML
  const htmlRes = await safeFetch(url, {
    limit: LIMIT_HTML,
    timeoutMs,
    accept: 'text/html, application/xhtml+xml;q=0.9, */*;q=0.5',
    allowUnsafeForTest,
  })
  if (!htmlRes.ok) {
    return {
      ok: false,
      ...(htmlRes.blocked ? { blocked: true } : {}),
      reason: htmlRes.reason || 'html_fetch_failed',
    }
  }

  const pageUrl = htmlRes.finalUrl || url
  const html = htmlRes.body.toString('utf8')
  const { og, logos, manifests, themeColor } = extractCandidates(html, pageUrl)
  const bg = themeColor || DEFAULT_BG

  let session = externalSession
  let ownsSession = false
  if (!session) {
    session = await createCoverSession()
    ownsSession = true
  }

  try {
    const file = coverFileName(url)
    const persist = (kind, encoded) => {
      if (outDir) {
        writeAtomic(join(outDir, file), encoded.buffer)
      }
      return {
        ok: true,
        kind,
        file,
        bg,
        captured,
        bytes: encoded.buffer.length,
        width: encoded.width,
        height: encoded.height,
      }
    }

    // Tier 1: og:image / twitter:image
    for (const candidateUrl of og.slice(0, 6)) {
      const imgRes = await safeFetch(candidateUrl, {
        limit: LIMIT_IMAGE,
        timeoutMs,
        accept: 'image/webp, image/png, image/jpeg, image/*;q=0.8',
        allowUnsafeForTest,
      })
      if (!imgRes.ok) continue
      const mime = sniffImageMime(imgRes.body, imgRes.contentType)
      if (!mime || mime === 'image/svg+xml') continue
      const dataUrl = `data:${mime};base64,${imgRes.body.toString('base64')}`
      const encoded = await encodeInSandbox(session.sandboxPage, { dataUrl, mode: 'og' })
      if (encoded.ok) return persist('og', encoded)
    }

    // Tier 2: high-res logo / apple-touch-icon / SVG / manifest icons
    const mergedLogos = new Map(logos.map((item) => [item.url, item]))
    if (manifests.length) {
      const manifestIcons = await fetchManifestLogos(manifests, { timeoutMs, allowUnsafeForTest })
      for (const item of manifestIcons) {
        const prev = mergedLogos.get(item.url)
        if (!prev || item.score > prev.score) mergedLogos.set(item.url, item)
      }
    }
    const sortedLogos = [...mergedLogos.values()].sort((a, b) => b.score - a.score)

    for (const candidate of sortedLogos.slice(0, 8)) {
      const imgRes = await safeFetch(candidate.url, {
        limit: LIMIT_IMAGE,
        timeoutMs,
        accept: 'image/svg+xml, image/png, image/webp, image/jpeg, image/x-icon, image/*;q=0.8',
        allowUnsafeForTest,
      })
      if (!imgRes.ok) continue
      const mime = sniffImageMime(imgRes.body, imgRes.contentType)
      if (!mime) continue
      const isSvg = mime === 'image/svg+xml' || candidate.isSvg
      const dataUrl = `data:${mime};base64,${imgRes.body.toString('base64')}`
      const encoded = await encodeInSandbox(session.sandboxPage, { dataUrl, mode: 'logo', isSvg })
      if (encoded.ok) return persist('logo', encoded)
    }

    // Tier 3: headless browser first-screen screenshot fallback
    const shot = await captureScreenshotTier(pageUrl, session, {
      allowUnsafeForTest,
      shotTimeoutMs,
      shotWaitMs,
    })
    if (shot.ok) return persist('shot', shot)

    return { ok: false, reason: shot.reason || 'all_tiers_failed' }
  } finally {
    if (ownsSession) await session.close()
  }
}

export function writeCoverIndex(indexPath, { varName, base = 'covers/', extBase = '', items = {} }) {
  if (!IDENT_RE.test(String(varName || ''))) {
    throw new Error(`Invalid varName: ${varName}`)
  }
  const sortedItems = {}
  for (const key of Object.keys(items).sort()) {
    sortedItems[key] = items[key]
  }
  const payload = {
    v: 1,
    base: String(base),
    extBase: String(extBase),
    items: sortedItems,
  }
  const json = JSON.stringify(payload, null, 2)
  if (json.includes('<') || json.includes('>')) {
    throw new Error('Serialized cover index contains forbidden HTML characters (< or >)')
  }
  const output = `const ${varName} = ${json}\n`
  writeAtomic(indexPath, output)
  return output
}

export function readExistingCoverIndex(indexPath) {
  if (!indexPath || !existsSync(indexPath)) return null
  const raw = readFileSync(indexPath, 'utf8').trim()
  const match = raw.match(/^const\s+[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*([\s\S]+)$/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[1])
    if (parsed && typeof parsed === 'object' && parsed.items && typeof parsed.items === 'object') {
      return parsed
    }
  } catch {
    return null
  }
  return null
}

function isFreshEntry(entry, outDir, maxAgeDays, nowMs) {
  if (!Array.isArray(entry) || entry.length < 4) return false
  const [, file, , captured] = entry
  if (typeof file !== 'string' || !COVER_FILE_RE.test(file)) return false
  if (typeof captured !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(captured)) return false
  const capturedMs = Date.parse(`${captured}T00:00:00+08:00`)
  if (!Number.isFinite(capturedMs)) return false
  if (nowMs - capturedMs >= maxAgeDays * DAY_MS) return false
  const filePath = join(outDir, file)
  try {
    const st = statSync(filePath)
    return st.isFile() && st.size > 0
  } catch {
    return false
  }
}

export async function runCoverBatch(urls, options = {}) {
  const {
    outDir,
    indexPath,
    varName = 'coversPicks',
    base = 'covers/',
    extBase = '',
    extTier = false,
    concurrency = 3,
    maxAge = 90,
    reportPath = null,
    allowUnsafeForTest = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    shotTimeoutMs = DEFAULT_SHOT_TIMEOUT_MS,
    shotWaitMs = DEFAULT_SHOT_WAIT_MS,
    nowMs = Date.now(),
    captured = todayDateString(),
  } = options

  const existing = readExistingCoverIndex(indexPath)
  const items = existing?.items ? { ...existing.items } : {}
  const uniqueUrls = [...new Set(urls)]

  const report = {
    total: uniqueUrls.length,
    skipped: 0,
    processed: 0,
    succeeded: 0,
    failed: 0,
    hits: { og: 0, logo: 0, shot: 0 },
    failures: [],
  }

  const pending = []
  for (const url of uniqueUrls) {
    if (isFreshEntry(items[url], outDir, maxAge, nowMs)) {
      report.skipped++
    } else {
      pending.push(url)
    }
  }

  if (pending.length > 0) {
    const session = await createCoverSession()
    const workers = Math.max(1, Math.min(8, Number(concurrency) || 3))
    let cursor = 0
    try {
      await Promise.all(
        Array.from({ length: Math.min(workers, pending.length) }, async () => {
          while (cursor < pending.length) {
            const url = pending[cursor++]
            report.processed++
            const res = await collectSiteCover(url, {
              outDir,
              allowUnsafeForTest,
              session,
              timeoutMs,
              shotTimeoutMs,
              shotWaitMs,
              captured,
            })
            if (res.ok) {
              report.succeeded++
              report.hits[res.kind] = (report.hits[res.kind] || 0) + 1
              items[url] = extTier
                ? [res.kind, res.file, res.bg, res.captured, 1]
                : [res.kind, res.file, res.bg, res.captured]
            } else {
              report.failed++
              report.failures.push({ url, reason: res.reason })
            }
          }
        })
      )
    } finally {
      await session.close()
    }
  }

  if (indexPath) {
    writeCoverIndex(indexPath, { varName, base, extBase, items })
  }
  if (reportPath) {
    writeAtomic(reportPath, JSON.stringify(report, null, 2) + '\n')
  }
  return { report, items }
}

function loadScopeUrls(scopeStr) {
  const scopes = String(scopeStr || 'picks')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  const urls = []
  const seen = new Set()
  const add = (u) => {
    if (typeof u === 'string' && u && !seen.has(u)) {
      seen.add(u)
      urls.push(u)
    }
  }

  for (const scope of scopes) {
    if (scope === 'picks') {
      const code = readFileSync(join(ROOT, 'showcase/picks.js'), 'utf8')
      const picks = runInNewContext(code + '\npicks', {}, { timeout: 1000 })
      for (const item of picks) add(item.url)
    } else if (scope === 'campuses' || scope === 'all') {
      const raw = readFileSync(join(ROOT, 'showcase/library/campuses.js'), 'utf8')
      const campuses = JSON.parse(raw.replace(/^const webshowCampuses = /, ''))
      for (const campus of campuses) {
        for (const site of campus.sites || []) add(site.url)
      }
    }
    if (scope === 'seeds' || scope === 'all') {
      const raw = readFileSync(join(ROOT, 'showcase/library/sites.js'), 'utf8')
      const sites = JSON.parse(raw.replace(/^const webshowSites = /, ''))
      if (scope === 'all') {
        for (const row of sites) add(row[0])
      } else {
        const noted = sites.filter((row) => typeof row[8] === 'string' && row[8].trim().length > 0)
        const picked = noted.slice(0, 600)
        if (picked.length < 600) {
          const pickedSet = new Set(picked.map((r) => r[0]))
          for (const row of sites) {
            if (picked.length >= 600) break
            if (!pickedSet.has(row[0])) {
              pickedSet.add(row[0])
              picked.push(row)
            }
          }
        }
        for (const row of picked) add(row[0])
      }
    }
  }
  return { scopes, urls }
}

function parseCliArgs(argv) {
  const opts = {
    scope: 'picks',
    outDir: resolve(ROOT, 'showcase/covers'),
    indexPath: null,
    varName: null,
    base: null,
    extBase: '',
    extTier: false,
    limit: null,
    concurrency: 3,
    maxAge: 90,
    reportPath: resolve(ROOT, '.verification/cover-report.json'),
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => argv[++i]
    if (arg === '--scope') opts.scope = next()
    else if (arg === '--out-dir') opts.outDir = resolve(next())
    else if (arg === '--index') opts.indexPath = resolve(next())
    else if (arg === '--var-name') opts.varName = next()
    else if (arg === '--base') opts.base = next()
    else if (arg === '--ext-base') opts.extBase = next()
    else if (arg === '--ext-tier') opts.extTier = true
    else if (arg === '--limit') opts.limit = Number(next())
    else if (arg === '--concurrency') opts.concurrency = Math.max(1, Math.min(8, Number(next()) || 3))
    else if (arg === '--max-age') opts.maxAge = Number(next())
    else if (arg === '--report') opts.reportPath = resolve(next())
  }
  return opts
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2))
  const { scopes, urls } = loadScopeUrls(cli.scope)
  const isPicksOnly = scopes.length === 1 && scopes[0] === 'picks'

  const indexPath = cli.indexPath || resolve(ROOT, isPicksOnly ? 'showcase/covers-data.js' : 'showcase/library/covers-data.js')
  const varName = cli.varName || (isPicksOnly ? 'coversPicks' : 'coversLibrary')
  const base = cli.base ?? (isPicksOnly ? 'covers/' : '../covers/')
  const targetUrls = Number.isFinite(cli.limit) && cli.limit > 0 ? urls.slice(0, cli.limit) : urls

  const { report } = await runCoverBatch(targetUrls, {
    outDir: cli.outDir,
    indexPath,
    varName,
    base,
    extBase: cli.extBase,
    extTier: cli.extTier,
    concurrency: cli.concurrency,
    maxAge: cli.maxAge,
    reportPath: cli.reportPath,
    allowUnsafeForTest: false,
  })
  console.log(JSON.stringify(report, null, 2))
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
