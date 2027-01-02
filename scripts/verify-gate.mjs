// Automated Role-Based Clearance (R0 / R1 / R2) & Todo Spec Verification Gate for WebShow.
// Zero third-party dependencies (Node.js >= 24 built-ins only).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, posix } from 'node:path'
import { buildHTML } from './export-html.mjs'
import { coverFiles, directoryFiles } from '../live/directory.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const hasFlag = (flag) => args.includes(flag)
function argValue(flag, fallback = null) {
  const idx = args.indexOf(flag)
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback
}

const rawRole = (argValue('--role', '') || (hasFlag('--gatekeeper') ? 'R1' : '')).toUpperCase()
const role = ['R0', 'R1', 'R2'].includes(rawRole) ? rawRole : null
const todoArg = argValue('--todo', null)
const runFullTests = hasFlag('--full')
const baseRef = argValue('--base', 'main')
const cliAllowArg = argValue('--allow', '')

const ROLE_RANK = { R0: 0, R1: 1, R2: 2 }

const L0_REDZONE_PREFIXES = [
  'live/auth.mjs',
  'live/github.mjs',
  'live/db.mjs',
  'live/probe.mjs',
  'live/relay.mjs',
  'live/checks.mjs',
  'deploy/',
  'scripts/package-live.mjs',
  'scripts/package-linux.mjs',
  'scripts/connect.mjs',
  'scripts/verify-gate.mjs',
  'package.json',
  'package-lock.json',
  'AGENTS.md',
  'CLAUDE.md',
  '.trae/',
  '.cursorrules',
  'docs/blueprint/',
  'docs/todo/',
]

const FORBIDDEN_ARTIFACT_PATTERNS = [
  /\.sqlite(?:-wal|-shm)?$/i,
  /^\.verification\//,
  /^\.worktrees\//,
  /^\.release\//,
  /^\.webshow(?:-live)?\//,
  /(?:^|\/)\.env(?:\..+)?$/i,
  /\.(?:pem|key|p12)$/i,
  /\.(?:bak|tmp|orig|swp)$/i,
]

const EXPECTED_SHOWCASE_ROOT = [
  '.nojekyll',
  'app.js',
  'comments.js',
  'community.css',
  'community.html',
  'community.js',
  'cover.png',
  'covers-data.js',
  'covers.js',
  'index.html',
  'languages.js',
  'library',
  'mark.svg',
  'network-data.js',
  'network.js',
  'picks.js',
  'prints.js',
  'shell.js',
  'style.css',
].sort()

const EXPECTED_SHOWCASE_LIBRARY = [
  'campuses.js',
  'circles.css',
  'circles.js',
  'covers-data.js',
  'credits.txt',
  'index.html',
  'library.css',
  'library.js',
  'network-data.js',
  'sites.js',
  'stream.css',
  'stream.js',
].sort()

const failures = []
const notes = []
const fail = (rule, detail) => failures.push(`[${rule}] ${detail}`)
const ok = (label) => notes.push(`PASS  ${label}`)

function git(...cmdArgs) {
  return execFileSync('git', cmdArgs, { cwd: root, encoding: 'utf8' }).trim()
}

function parseTodoSpec(todoInput) {
  const numMatch = String(todoInput).match(/(\d+)/)
  if (!numMatch) throw new Error(`Invalid --todo identifier '${todoInput}'. Expected number like '3' or 'TODO-003'.`)
  const padded = String(Number(numMatch[1])).padStart(3, '0')
  const specRel = `docs/todo/TODO-${padded}.md`
  const specPath = join(root, specRel)
  if (!existsSync(specPath)) {
    throw new Error(`Todo specification file not found: ${specRel}`)
  }
  const raw = readFileSync(specPath, 'utf8').replaceAll('\r\n', '\n')
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n/)
  if (!fmMatch) throw new Error(`${specRel} is missing YAML frontmatter header block.`)
  const spec = { id: Number(numMatch[1]), file: specRel, allow: [], verify: [] }
  let currentList = null
  for (const line of fmMatch[1].split('\n')) {
    const listMatch = line.match(/^\s*-\s+(.+)$/)
    if (listMatch && currentList) {
      spec[currentList].push(listMatch[1].trim().replace(/^['"]|['"]$/g, ''))
      continue
    }
    currentList = null
    const kv = line.match(/^([a-z_]+):\s*(.*)$/)
    if (!kv) continue
    const [, k, v] = kv
    if (!v.trim()) {
      if (k === 'allow' || k === 'verify') currentList = k
    } else {
      spec[k] = v.trim().replace(/^['"]|['"]$/g, '')
    }
  }
  return spec
}

if (rawRole && !role) {
  fail('INVALID_ROLE', `Unknown --role '${rawRole}'. Valid roles are R0, R1, or R2.`)
}
if (role === 'R2' && !todoArg) {
  fail(
    'MISSING_TODO_ID',
    'Role R2 requires specifying the assigned todo number: `npm run verify:gate -- --role R2 --todo <N>`.'
  )
}

let todoSpec = null
if (todoArg) {
  try {
    todoSpec = parseTodoSpec(todoArg)
    const minRole = (todoSpec.min_role || 'R2').toUpperCase()
    const status = (todoSpec.status || 'READY').toUpperCase()
    if (role && ROLE_RANK[role] > ROLE_RANK[minRole]) {
      fail(
        'INSUFFICIENT_CLEARANCE',
        `Todo #${todoSpec.id} (${todoSpec.file}) requires minimum role '${minRole}', but current session role is '${role}'.`
      )
    } else if (role === 'R2' && status !== 'READY') {
      fail(
        'TODO_NOT_READY',
        `Todo #${todoSpec.id} (${todoSpec.file}) has status '${status}' instead of 'READY'. Select a READY todo or wait for R1 to unlock its upstream dependencies.`
      )
    } else {
      ok(
        `Loaded Todo #${todoSpec.id} spec (${todoSpec.file}, status=${status}, min_role=${minRole}, allow=${todoSpec.allow.length} file(s))`
      )
    }
  } catch (error) {
    fail('TODO_SPEC_ERROR', error.message)
  }
}

const allowSet = todoSpec?.allow?.length
  ? new Set(todoSpec.allow.map((s) => s.replaceAll('\\', '/')))
  : cliAllowArg
    ? new Set(
        cliAllowArg
          .split(',')
          .map((s) => s.trim().replaceAll('\\', '/'))
          .filter(Boolean)
      )
    : null

// 1. Branch & Git Isolation Check
let branch = 'UNKNOWN'
let changedFiles = []
try {
  branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  if (role === 'R2') {
    if (branch === 'main' || branch === 'gh-pages' || branch === 'HEAD') {
      fail(
        'BRANCH_LOCK',
        `Role R2 is strictly forbidden from working on '${branch}'. Create isolated branch '${todoSpec?.branch || 'task/todo-XXX-slug'}' first.`
      )
    } else if (todoSpec?.branch && branch !== todoSpec.branch) {
      fail(
        'BRANCH_MISMATCH',
        `Role R2 working on Todo #${todoSpec.id} must use branch '${todoSpec.branch}' (current branch is '${branch}').`
      )
    } else if (!branch.startsWith('task/todo-')) {
      fail('BRANCH_NAMING', `Role R2 branch '${branch}' must follow naming convention 'task/todo-<NNN>-<slug>'.`)
    }
  } else if (role !== 'R1' && role !== 'R0' && (branch === 'main' || branch === 'gh-pages')) {
    const dirty = git('status', '--porcelain')
    if (dirty) {
      fail(
        'PROTECTED_BRANCH',
        `Uncommitted changes detected directly on protected branch '${branch}'. Switch to a task branch or pass '--role R1' during authorized merge audit.`
      )
    }
  }

  const diffSet = new Set()
  const baseExists =
    spawnSync('git', ['rev-parse', '--verify', baseRef], { cwd: root, stdio: 'ignore' }).status === 0
  if (baseExists && branch !== baseRef) {
    for (const line of git('diff', '--name-only', `${baseRef}...HEAD`).split(/\r?\n/)) {
      if (line.trim()) diffSet.add(line.trim().replaceAll('\\', '/'))
    }
  }
  for (const line of git('diff', '--name-only', 'HEAD').split(/\r?\n/)) {
    if (line.trim()) diffSet.add(line.trim().replaceAll('\\', '/'))
  }
  for (const line of git('ls-files', '--others', '--exclude-standard').split(/\r?\n/)) {
    if (line.trim()) diffSet.add(line.trim().replaceAll('\\', '/'))
  }
  changedFiles = [...diffSet].sort()
  ok(
    `Git workspace checked (role=${role || 'UNSPECIFIED'}, branch='${branch}', ${changedFiles.length} changed/new file(s) vs '${baseRef}')`
  )
} catch (error) {
  fail('GIT_CHECK', `Failed to inspect git state: ${error.message}`)
}

// 2. Forbidden Artifacts, L0 Redzone & Todo Allowlist Check
for (const file of changedFiles) {
  for (const pattern of FORBIDDEN_ARTIFACT_PATTERNS) {
    if (pattern.test(file)) {
      fail('FORBIDDEN_ARTIFACT', `Prohibited runtime/secret/temp file in workspace or commit: '${file}'`)
    }
  }
  if (role === 'R2') {
    const hitRedzone = L0_REDZONE_PREFIXES.find((p) => (p.endsWith('/') ? file.startsWith(p) : file === p))
    if (hitRedzone) {
      fail('L0_CLEARANCE_VIOLATION', `Role R2 modified L0 restricted path '${file}' (matched '${hitRedzone}').`)
    }
  }
  if (allowSet && !(role === 'R1' && branch === 'main') && !allowSet.has(file)) {
    fail(
      'ALLOWLIST_VIOLATION',
      `Modified file '${file}' is outside Todo allowlist: [${[...allowSet].join(', ')}]`
    )
  }
}
if (!failures.some((f) => f.includes('VIOLATION') || f.includes('FORBIDDEN_ARTIFACT'))) {
  ok('Role territory & file allowlist boundaries verified')
}

// 3. Zero Runtime Dependency Lock
try {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const deps = Object.keys(pkg.dependencies || {})
  const devDeps = Object.keys(pkg.devDependencies || {})
  const extraDeps = [...deps, ...devDeps].filter((d) => d !== 'playwright')
  if (extraDeps.length > 0) {
    fail(
      'ZERO_DEPENDENCY_LOCK',
      `Unauthorized npm packages added to package.json: ${extraDeps.join(', ')}. WebShow enforces zero third-party runtime dependencies.`
    )
  } else {
    ok('Zero new npm dependency lock verified')
  }
} catch (error) {
  fail('PACKAGE_JSON', `Invalid package.json: ${error.message}`)
}

// 4. Four-Way Showcase Manifest & Strict CSP / Zero External Asset Check
try {
  const actualShowcaseAll = readdirSync(join(root, 'showcase')).sort()
  const hasCoversDir = actualShowcaseAll.includes('covers')
  const actualShowcase = actualShowcaseAll.filter((name) => name !== 'covers')
  const actualLibrary = readdirSync(join(root, 'showcase', 'library')).sort()
  if (JSON.stringify(actualShowcase) !== JSON.stringify(EXPECTED_SHOWCASE_ROOT)) {
    fail(
      'SHOWCASE_MANIFEST',
      `showcase/ files drifted!\n  Expected: ${EXPECTED_SHOWCASE_ROOT.join(', ')}\n  Actual:   ${actualShowcase.join(', ')}`
    )
  }
  if (hasCoversDir) {
    coverFiles()
  }
  if (JSON.stringify(actualLibrary) !== JSON.stringify(EXPECTED_SHOWCASE_LIBRARY)) {
    fail(
      'LIBRARY_MANIFEST',
      `showcase/library/ files drifted!\n  Expected: ${EXPECTED_SHOWCASE_LIBRARY.join(', ')}\n  Actual:   ${actualLibrary.join(', ')}`
    )
  }
  for (const rel of directoryFiles) {
    if (!existsSync(join(root, 'showcase', rel))) {
      fail('LIVE_DIRECTORY_SYNC', `live/directory.mjs references missing showcase/${rel}`)
    }
  }

  const htmlTargets = [
    'showcase/index.html',
    'showcase/community.html',
    'showcase/library/index.html',
    'live/public/index.html',
  ]
  const externalLeakRegex =
    /<iframe\b|<base\b|<script\b[^>]*\bsrc=["']https?:|<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']https?:|<img\b[^>]*\bsrc=["']https?:|http:\/\//i
  for (const rel of htmlTargets) {
    const html = readFileSync(join(root, rel), 'utf8')
    if (externalLeakRegex.test(html)) {
      fail('EXTERNAL_LEAK_CSP', `${rel} contains forbidden external resource/iframe or insecure http:// URL.`)
    }
  }
  ok('Showcase 4-way manifest & zero-external-resource HTML invariants verified')
} catch (error) {
  fail('SHOWCASE_CHECK', error.message)
}

// 5. Syntax Check on Changed JS/MJS Files & Deterministic Offline Build Check
try {
  const jsToCheck = changedFiles.filter(
    (f) => (f.endsWith('.js') || f.endsWith('.mjs')) && existsSync(join(root, f)) && statSync(join(root, f)).isFile()
  )
  for (const rel of jsToCheck) {
    const res = spawnSync(process.execPath, ['--check', join(root, rel)], { encoding: 'utf8' })
    if (res.status !== 0) {
      fail('SYNTAX_ERROR', `node --check failed on ${rel}:\n${res.stderr}`)
    }
  }
  const built = await buildHTML()
  const onDisk = readFileSync(join(root, 'Webshow.html'), 'utf8')
  if (built !== onDisk) {
    fail('OFFLINE_BUNDLE_DRIFT', 'Webshow.html is out of sync with source files. Run `npm run build` before committing.')
  } else {
    ok(`JS syntax (${jsToCheck.length} changed JS/MJS checked) & deterministic Webshow.html build verified`)
  }
} catch (error) {
  fail('BUILD_SYNTAX_CHECK', error.message)
}

// 6. Optional Full Regression Suite (--full)
if (runFullTests && failures.length === 0) {
  if (!existsSync(join(root, 'node_modules', 'playwright'))) {
    fail(
      'MISSING_NODE_MODULES',
      'node_modules/playwright is missing in this worktree. Run `npm ci` (NEVER `npm install`, so package-lock.json stays untouched) or link shared node_modules before running browser tests.'
    )
  } else {
    console.log('Running full automated test suite (concurrency=2)...')
    const testFiles = readdirSync(join(root, 'test'))
      .filter((f) => f.endsWith('.test.mjs'))
      .sort()
      .map((f) => posix.join('test', f))
    const res = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...testFiles], {
      cwd: root,
      stdio: 'inherit',
    })
    if (res.status !== 0) {
      fail('FULL_TEST_SUITE', `Automated regression suite exited with code ${res.status}`)
    } else {
      ok(`Full test suite (${testFiles.length} test files) passed`)
    }
  }
}

console.log('\n=== WebShow Verification Gate Summary ===')
for (const n of notes) console.log('  ' + n)
if (failures.length > 0) {
  console.error(`\nGATE FAILED with ${failures.length} violation(s):`)
  for (const f of failures) console.error('  FAIL  ' + f)
  process.exit(1)
}
console.log('GATE RESULT: PASSED\n')
