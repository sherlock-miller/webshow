// Only named production inputs go to the server. Never archive the repository recursively.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { coverFiles, directoryFiles } from '../live/directory.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const sha = (data) => createHash('sha256').update(data).digest('hex')
const names = [
  'LICENSE',
  'catalog.mjs',
  'sites.mjs',
  'public/choices.js',
  ...directoryFiles.map((n) => 'showcase/' + n),
  ...coverFiles().map((n) => 'showcase/' + n),
  ...['admin', 'api', 'auth', 'checks', 'community', 'db', 'directory', 'github', 'probe', 'relay', 'server', 'works'].map(
    (n) => 'live/' + n + '.mjs'
  ),
  ...[
    'account.js',
    'app.js',
    'atlas.svg',
    'circle.js',
    'community.js',
    'directory.css',
    'directory.js',
    'discovery.js',
    'index.html',
    'main.css',
    'mark.svg',
    'review.js',
    'studio.js',
    'ui.js',
  ].map((n) => 'live/public/' + n),
  ...[
    'install.sh',
    'webshow.service',
    'webshow-edge.service',
    'webshow-backup.service',
    'webshow-backup.timer',
    'webshow-admin',
    'runtime.sha256',
    'Caddyfile.public',
    'Caddyfile.private',
  ].map((n) => 'deploy/' + n),
].sort()
const isBinary = (name) => /\.(?:webp|png)$/i.test(name)
const files = names.map((name) => [
  name,
  isBinary(name)
    ? readFileSync(join(root, name))
    : readFileSync(join(root, name), 'utf8').replaceAll('\r\n', '\n'),
])
const manifest = files.map(([name, body]) => sha(body) + '  ' + name + '\n').join('')
const version = sha(manifest).slice(0, 16)
const output = join(root, '.release')
const dir = join(output, version)
for (const [name, body] of [...files, ['SHA256SUMS', manifest]]) {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  if (existsSync(path)) {
    const existing = Buffer.isBuffer(body) ? readFileSync(path) : readFileSync(path, 'utf8')
    const same = Buffer.isBuffer(body) ? existing.equals(body) : existing === body
    if (!same) throw new Error('Existing release modified: ' + name)
  }
  if (!existsSync(path)) writeFileSync(path, body, { flag: 'wx' })
  if (name.endsWith('.js') || name.endsWith('.mjs')) execFileSync(process.execPath, ['--check', path])
}
const archive = join(output, 'webshow-' + version + '.tar.gz')
execFileSync('tar', ['-czf', archive, '-C', dir, ...names, 'SHA256SUMS'])
const entries = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split(/\r?\n/)
if (entries.length !== names.length + 1 || entries.some((n) => !names.includes(n) && n !== 'SHA256SUMS')) {
  throw new Error('Unexpected archive contents.')
}
const hash = sha(readFileSync(archive))
writeFileSync(archive + '.sha256', hash + '  webshow-' + version + '.tar.gz\n')
console.log(JSON.stringify({ version, archive, hash, files: entries.length }))
