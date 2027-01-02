import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { digest } from './auth.mjs'
import { DAY, fail } from './db.mjs'

const read = (file) => readFileSync(new URL('../showcase/' + file, import.meta.url), 'utf8')
const directoryId = (url) => 'dir-' + digest(url)
export const COVER_FILE_PATTERN = /^[a-f0-9]{16}\.webp$/
export const COVER_MAX_BYTES = 122880
export const directoryFiles = [
  'index.html', 'style.css', 'app.js', 'covers.js', 'covers-data.js', 'languages.js', 'network.js', 'network-data.js', 'picks.js', 'prints.js', 'shell.js', 'mark.svg',
  'library/index.html', 'library/library.css', 'library/library.js', 'library/sites.js', 'library/covers-data.js', 'library/network-data.js', 'library/credits.txt',
  'library/stream.css', 'library/stream.js',
  'library/campuses.js', 'library/circles.js', 'library/circles.css',
]

export function coverFiles(baseDir = new URL('../showcase/covers/', import.meta.url)) {
  if (!existsSync(baseDir)) return []
  const stat = statSync(baseDir)
  if (!stat.isDirectory()) throw new Error('showcase/covers 必须为目录。')
  const entries = readdirSync(baseDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  const list = []
  for (const entry of entries) {
    if (!entry.isFile()) throw new Error('showcase/covers 包含非法目录项: ' + entry.name)
    if (!COVER_FILE_PATTERN.test(entry.name)) throw new Error('showcase/covers 包含非法文件名: ' + entry.name)
    const size = statSync(new URL(entry.name, baseDir)).size
    if (size > COVER_MAX_BYTES) throw new Error('showcase/covers 文件超过 120 KiB 限制: ' + entry.name)
    list.push('covers/' + entry.name)
  }
  return list
}
let entries

function catalogue() {
  if (entries) return entries
  const sites = new Map()
  function add(raw, name, date) {
    const url = new URL(raw)
    const expires = Date.parse(date + 'T00:00:00+08:00') + 90 * DAY
    if (url.protocol !== 'https:' || url.username || url.password || !Number.isFinite(expires)) return
    const id = directoryId(url.href)
    if (!sites.has(id) || sites.get(id).expires <= expires)
      sites.set(id, { id, url: url.href, name, expires })
  }
  // The generated library is strictly JSON with a fixed prefix. Only the
  // first-party editorial module is JavaScript, also shipped to the browser.
  const library = JSON.parse(read('library/sites.js').replace(/^const webshowSites = /, ''))
  for (const [url, title, , , , , date] of library) add(url, title, date)
  const campuses = JSON.parse(read('library/campuses.js').replace(/^const webshowCampuses = /, ''))
  for (const campus of campuses)
    for (const site of campus.sites) add(site.url, site.title, site.checked)
  const picks = runInNewContext(read('picks.js') + '\npicks', {}, { timeout: 1000 })
  for (const item of picks) add(item.url, item.title, item.checked)
  entries = sites
  return sites
}

export function directoryEntry(db, key) {
  const id = key?.startsWith('dir-') ? key : directoryId(key || '')
  const site = catalogue().get(id)
  if (!site || site.expires <= Date.now()) fail(404, '此站点不在当前目录或已到期。')
  const work = db.prepare('SELECT id FROM works WHERE url=? AND reviewed IS NOT NULL').get(site.url)
  return { ...site, id: work?.id ?? id }
}

export function directoryWork(db, id, create = false) {
  const site = directoryEntry(db, id)
  if (site.id !== id) fail(409, '该站点已通过作品审核，请刷新后查看评论。')
  const data = JSON.stringify({ name: site.name, directoryUrl: site.url })
  // Allocate the FK parent only for a real comment or save. Its internal URL
  // cannot reserve the original URL or count as a reviewed submission.
  if (create) db.prepare(`INSERT OR IGNORE INTO works(id,url,data,kind,status,updated)
    VALUES(?,?,?,'reader','active',?)`).run(id, '/#comments/' + id, data, Date.now())
  return { id, data, owner: null, kind: 'reader' }
}

export function savedDirectoryEntry(db, id) {
  if (typeof id !== 'string' || !id.startsWith('dir-')) return null
  const site = catalogue().get(id)
  if (!site || site.expires <= Date.now()) return null
  if (db.prepare('SELECT id FROM works WHERE url=? AND reviewed IS NOT NULL').get(site.url)) return null
  return { id: site.id, name: site.name, url: site.url }
}

export function resolveSaveTarget(db, rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  let url
  try {
    url = new URL(rawUrl.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  const work = db
    .prepare('SELECT id,status,kind FROM works WHERE url=? AND reviewed IS NOT NULL')
    .get(url.href)
  if (work) {
    return work.status === 'active' && work.kind !== 'lab'
      ? { id: work.id, directory: false }
      : null
  }
  const id = directoryId(url.href)
  const site = catalogue().get(id)
  if (site && site.expires > Date.now()) return { id, directory: true }
  return null
}

// On first editorial approval the discussion and saves move with the URL,
// including pending reviews, reply chains and reports. Subsequent pauses apply normally.
export function mergeDirectory(db, work) {
  const id = directoryId(work.url)
  if (!db.prepare('SELECT id FROM works WHERE id=?').get(id)) return
  for (const table of ['comments', 'reports', 'notices'])
    db.prepare('UPDATE ' + table + ' SET work=? WHERE work=?').run(work.id, id)
  db.prepare(
    `INSERT OR IGNORE INTO reactions(user,work,kind,at)
     SELECT user,?,kind,at FROM reactions WHERE work=?`
  ).run(work.id, id)
  db.prepare('DELETE FROM reactions WHERE work=?').run(id)
  db.prepare('DELETE FROM works WHERE id=?').run(id)
}
