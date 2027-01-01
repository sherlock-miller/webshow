// This file is also the child process entry point. Keep imports limited to Node built-ins.
import { createHash } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIPv4 } from 'node:net'

const restricted = new BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.31.196.0', 24],
  ['192.52.193.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['192.175.48.0', 24],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
])
  restricted.addSubnet(address, prefix)
restricted.addAddress('168.63.129.16')

export function publicAddress(ip) {
  return isIPv4(ip) && !restricted.check(ip)
}

export function externalURL(value) {
  const url = URL.parse(value)
  if (
    !url ||
    typeof value !== 'string' ||
    value.length > 2048 ||
    url.href.length > 2048 ||
    /[\u0000-\u0020\u007f\\]/.test(value) ||
    !/^https:\/\/[^/]/i.test(value) ||
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.hostname.length > 253 ||
    !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url.hostname) ||
    url.hostname.split('.').some((label) => /^-|-$/.test(label) || label.length > 63) ||
    /\.(?:\d+|invalid|local|lan|internal|localhost|onion|home|test|example|arpa|corp|localdomain)$/.test(
      url.hostname
    ) ||
    /(^|\.)example\.(com|net|org)$/.test(url.hostname) ||
    /%(?:0a|0d|00|2f|5c|25)/i.test(url.pathname)
  )
    return null
  const params = [
    ...url.searchParams.keys(),
    ...new URLSearchParams(url.hash.slice(1).replaceAll('?', '&')).keys(),
  ]
  if (
    params.some((k) =>
      /(?:token|password|secret|authorization|signature|credential|session|api[-_]?key|^auth$|^code$|^sig$)/i.test(
        k
      )
    )
  )
    return null
  if (!url.hash) url.hash = ''
  if (!url.search) url.search = ''
  return url
}

export function verificationURL(url) {
  return new URL('webshow-verification.txt', url).href
}

export function verificationCandidates(url) {
  const dirUrl = verificationURL(url)
  const parsed = new URL(dirUrl)
  if (parsed.pathname === '/webshow-verification.txt') {
    return [dirUrl, parsed.origin + '/.well-known/webshow.txt']
  }
  return [dirUrl]
}

function isVerificationTarget(url) {
  return url.href === verificationURL(url) || url.href === url.origin + '/.well-known/webshow.txt'
}

async function resolveAddress(hostname) {
  const answers = await lookup(hostname, { family: 4, all: true })
  const addresses = answers.map((answer) => answer.address)
  if (!addresses.length || !addresses.every(publicAddress)) return null
  return addresses[0]
}

function download(url, ip, limit) {
  return new Promise((resolve, reject) => {
    // Connect to the one checked v4 address. The certificate and Host still use the real hostname.
    const req = request(
      {
        host: ip,
        family: 4,
        port: 443,
        path: url.pathname + url.search,
        servername: url.hostname,
        method: 'GET',
        agent: false,
        rejectUnauthorized: true,
        maxHeaderSize: 16384,
        signal: AbortSignal.timeout(6500),
        headers: {
          Host: url.hostname,
          Accept: 'text/html, text/plain, application/xhtml+xml',
          'Accept-Encoding': 'identity',
          'User-Agent': 'Webshow/1.0 (editor-approved link check)',
        },
      },
      (res) => {
        const type = res.headers['content-type']?.split(';')[0].trim().toLowerCase()
        const code = res.statusCode
        if (
          code !== 200 ||
          !['text/plain', 'text/html', 'application/xhtml+xml'].includes(type) ||
          (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') ||
          Number(res.headers['content-length']) > limit
        ) {
          resolve({ code, type })
          res.destroy()
          return
        }
        let size = 0
        const chunks = []
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > limit) {
            resolve({ code, type })
            res.destroy()
          } else chunks.push(chunk)
        })
        res.on('error', reject)
        res.on('end', () => resolve({ code, type, body: Buffer.concat(chunks).toString('utf8') }))
      }
    )
    req.on('error', reject)
    req.end()
  })
}

export function inspectResponse(response, { proof, assertion }) {
  const { code, body, type } = response
  if (code !== 200) return { ok: false, reason: 'HTTP ' + code }
  if (!body?.trim()) return { ok: false, reason: '内容为空、超限或格式不支持' }
  if (proof) {
    return type === 'text/plain' && body.trim() === proof
      ? { ok: true, reason: '验证文件一致' }
      : { ok: false, reason: '验证文件内容或类型不符' }
  }
  // Static text is only a change signal. It cannot certify a JS interaction.
  const normalized = body
    .replace(/<script\b[^>]*>[^]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[^]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]{0,2048}>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (assertion && !normalized.includes(assertion)) return { ok: false, reason: '未找到约定文字' }
  return {
    ok: true,
    reason: assertion ? '可达，匹配约定文字' : '可达',
    digest: createHash('sha256').update(normalized).digest('hex'),
  }
}

export async function probe(job) {
  const url = externalURL(job.url)
  if (!url || (job.proof && !isVerificationTarget(url)))
    return { ok: false, blocked: true, reason: '地址不受支持' }
  try {
    const ip = await resolveAddress(url.hostname)
    if (!ip) return { ok: false, blocked: true, reason: '解析结果不符合访问范围' }
    const response = await download(url, ip, job.proof ? 1024 : 1024 * 1024)
    return inspectResponse(response, job)
  } catch {
    return { ok: false, reason: '连接、域名解析或证书核验失败' }
  }
}

if (import.meta.main && process.send) {
  process.once('message', async (job) => {
    const result = await probe(job)
    process.send(result, () => process.disconnect())
  })
}
