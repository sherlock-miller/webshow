// Read-only release check, including actual lab interactions. No user data or credentials.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { checks } from './lab-assertions.mjs'

const target = URL.parse(process.argv[2] || 'http://127.0.0.1:4310')
if (
  !target ||
  !['https:', 'http:'].includes(target.protocol) ||
  target.username ||
  target.password ||
  (target.protocol === 'http:' && target.hostname !== '127.0.0.1')
)
  throw new Error('请提供 HTTPS 站点或本机回环入口。')
const { origin } = target
const request = (path) => fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) })
const ready = await request('/readyz')
assert.equal(ready.status, 200)
assert.equal((await ready.json()).ok, true)
const { sites } = await (await request('/api/feed')).json()
assert(sites.length)
const session = await (await request('/api/session')).json()
assert.equal(session.user, null)
for (const item of sites) {
  assert(!item.history && !item.hook && !item.owner && !item.proof)
  if (item.external) assert.equal(new URL(item.url).protocol, 'https:')
}
const browser = await chromium.launch({ channel: process.env.WEBSHOW_BROWSER_CHANNEL || undefined })
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, serviceWorkers: 'block' })
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push('浏览时意外加载第三方请求')
    return route.abort()
  })
  const rootDoc = await request('/')
  assert.equal(rootDoc.status, 200)
  assert.match(rootDoc.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(origin, { waitUntil: 'commit' })
  await page.waitForURL(origin + '/showcase/library/index.html#flow=1')
  await page.locator('#flowBar').waitFor({ state: 'visible' })
  await page.locator('#open[href]').waitFor({ state: 'visible' })
  const firstSite = await page.locator('#open').getAttribute('href')
  await page.locator('#nextSite').click()
  const secondSite = await page.locator('#open').getAttribute('href')
  assert.ok(firstSite && secondSite && firstSite !== secondSite)
  await page.goto(origin + '/#discover')
  await page.locator('#name').waitFor()
  const passed = []
  for (const [id, test] of Object.entries(checks)) {
    const site = sites.find((s) => s.id === id)
    assert(site && !site.external)
    assert.equal(site.url, origin + '/lab/' + id)
    await page.goto(origin + '/?work=' + id)
    const iframe = page.frameLocator('#frame iframe')
    await iframe.locator('main').waitFor()
    await test({
      getByLabel: iframe.getByLabel.bind(iframe),
      getByText: iframe.getByText.bind(iframe),
      getByRole: iframe.getByRole.bind(iframe),
      keyboard: page.keyboard,
    })
    passed.push(site.name)
  }
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({
      ready: true,
      works: sites.length,
      external: sites.filter((s) => s.external).length,
      checks: session.checks,
      interactions: passed,
    })
  )
} finally {
  await browser.close()
}
