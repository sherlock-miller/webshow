// Read-only, zero-PII export of approved live works into showcase pick candidates.
// Only whitelisted public fields are projected. Users, sessions, invites, visits,
// drafts, review rejections, reports and pending comments are never read.
import { DAY, openDB } from '../live/db.mjs'
import { externalURL } from '../live/probe.mjs'

export const REVIEW_WINDOW = 90 * DAY
const LANGUAGE_NAMES = ['中文', '英文', '日文', '德文', '韩文', '法文', '西班牙文', '葡萄牙文', '俄文']

function languages(raw) {
  const list = typeof raw === 'string' ? raw.split('、').filter((name) => LANGUAGE_NAMES.includes(name)) : []
  const unique = [...new Set(list)]
  return unique.length ? unique : [raw === '其他' ? '其他' : '未标注']
}

function shanghaiDate(timestamp) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestamp))
  const part = (type) => parts.find((item) => item.type === type).value
  return part('year') + '-' + part('month') + '-' + part('day')
}

function slug(hostname, title) {
  const words = (hostname.replace(/^www\./, '') + ' ' + String(title ?? ''))
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  const base = words.join('-').slice(0, 48).replace(/-+$/, '')
  return /^[a-z]/.test(base) ? base : 'site-' + base
}

function uniqueId(base, taken) {
  let id = base
  for (let n = 2; taken.has(id); n++) id = base + '-' + n
  taken.add(id)
  return id
}

export function exportApprovedPicks(db, { now = Date.now() } = {}) {
  const rows = db
    .prepare(
      `SELECT id,url,data,reviewed FROM works
    WHERE status='active' AND kind!='lab' AND url LIKE 'https://%' AND reviewed IS NOT NULL AND reviewed>?
    ORDER BY reviewed DESC, url`
    )
    .all(now - REVIEW_WINDOW)
  const approved = db.prepare(
    `SELECT note FROM history WHERE work=? AND action IN ('审核通过','复审通过') ORDER BY id DESC LIMIT 1`
  )
  const taken = new Set()
  const picks = []
  for (const row of rows) {
    const url = externalURL(row.url)
    // showcase/picks.js rejects any query string, credential or non-HTTPS entry point.
    if (!url || url.search || url.username || url.password) continue
    const data = JSON.parse(row.data)
    picks.push({
      id: uniqueId(slug(url.hostname, data.name), taken),
      title: data.name ?? '',
      name: data.name ?? '',
      author: data.author ?? '',
      url: url.href,
      kind: data.type ?? '',
      languages: languages(data.language),
      checked: shanghaiDate(row.reviewed),
      intro: data.description ?? '',
      task: data.expected ? (data.task ?? '') + ' 预期：' + data.expected : (data.task ?? ''),
      reviewNote: approved.get(row.id)?.note ?? '',
    })
  }
  return picks
}

if (import.meta.main) {
  const dir = process.argv[2]
  if (!dir) {
    console.error('用法：node scripts/export-showcase-picks.mjs <正式库所在目录>，候选条目以 JSON 打印到标准输出。')
    process.exitCode = 1
  } else {
    const db = openDB(dir, { readOnly: true })
    try {
      const picks = exportApprovedPicks(db)
      process.stdout.write(JSON.stringify({ generatedAt: new Date().toISOString(), count: picks.length, picks }, null, 2) + '\n')
    } finally {
      db.close()
    }
  }
}
