// This function is embedded in the HTML download and must not depend on Node.js.
export function createOfflineDemo({ catalog, pages, styles, demos, sample, samplingPage }, { siteDocument, createSubmissions, inspectWithRetry }) {
  const sites = catalog.map((item) => ({
    ...item, revision: 1, broken: false, status: 'pending', checked_revision: null,
    address: '离线作品 / ' + item.id,
  }))
  const events = []
  const urls = new Map()
  const entries = new Map()
  const submissions = createSubmissions({
    hasURL: (url) => Array.from(entries.values()).some((item) => item.url === url),
    get: (id) => structuredClone(entries.get(id)),
    put: (item) => entries.set(item.id, item),
    all: () => Array.from(entries.values()).reverse(),
  }, { ...sample, preview: objectURL(samplingPage) })

  function record(site, action, detail) {
    events.unshift({ site_id: site.id, time: new Date().toISOString(), action, detail })
    events.length = Math.min(events.length, 30)
  }

  function html(site) {
    return siteDocument(site, pages[site.id][site.broken ? 1 : 0], styles)
  }

  function objectURL(source) {
    if (!urls.has(source)) {
      urls.set(source, URL.createObjectURL(new Blob([source], { type: 'text/html;charset=utf-8' })))
    }
    return urls.get(source)
  }

  function feedItem(site) {
    return { ...site, url: objectURL(html(site)), version: site.checked_revision, previewVersion: site.revision }
  }

  // Runs inside a private copy of the sample. Only the outcome leaves its sandbox.
  function checkSample(id) {
    const find = (selector) => document.querySelector(selector)
    const fill = (selector, value) => {
      const input = find(selector)
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    let passed = false
    try {
      switch (id) {
        case 'orbit':
          fill('#speed', '2')
          passed = find('#reading').value === '2.0×'
          break
        case 'notes':
          find('.topics button').click()
          passed = find('article h2').textContent === '采样定理'
          break
        case 'palette':
          fill('#hex', '#34D399')
          find('.color-entry button').click()
          passed = find('#color').value === 'rgb(52, 211, 153)'
          break
        case 'lights':
          find('.windows button').click()
          passed = find('output').value === '已点亮 1 扇窗'
          break
        case 'aspect':
          fill('#width', '1200')
          Array.from(document.querySelectorAll('.ratios button')).find((button) => button.textContent === '4:3').click()
          passed = find('#dimensions').value === '1200 × 900 px'
          break
      }
    } finally {
      parent.postMessage({ id, passed }, '*')
    }
  }

  function inspect(site) {
    return new Promise((resolve) => {
      const frame = document.createElement('iframe')
      frame.hidden = true
      frame.setAttribute('sandbox', 'allow-scripts')
      function finish(passed) {
        clearTimeout(timeout)
        window.removeEventListener('message', receive)
        frame.remove()
        resolve(passed)
      }
      function receive(event) {
        if (event.source === frame.contentWindow && event.data?.id === site.id) finish(event.data.passed === true)
      }
      const timeout = setTimeout(() => finish(false), 5000)
      window.addEventListener('message', receive)
      const check = '<script>(' + checkSample.toString() + ')(' + JSON.stringify(site.id) + ')</script>'
      frame.srcdoc = html(site).replace('</body>', () => check + '</body>')
      document.body.append(frame)
    })
  }

  async function scan(transientId) {
    await Promise.all(sites.map(async (site) => {
      const revision = site.revision
      let offlineOnce = site.id === transientId
      const { issue, retry } = await inspectWithRetry(async () => {
        if (offlineOnce) {
          offlineOnce = false
          return { http: 503 }
        }
        return { issue: await inspect(site) ? null : '核心功能未通过：' + site.task }
      })
      if (revision !== site.revision) return
      const previous = site.status
      const needsReview = site.status === 'paused' || site.status === 'ready'
      site.status = issue ? 'paused' : needsReview ? 'ready' : 'active'
      site.checked_at = new Date().toISOString()
      if (!retry && previous === site.status && site.checked_revision === revision && site.reason === issue) return
      site.checked_revision = revision
      site.reason = issue
      const action = { active: retry ? '重试通过' : '检查通过', ready: '复检通过', paused: '暂停分发' }[site.status]
      record(site, action, '版本 ' + revision + ' · ' + retry + (issue ?? '核心功能通过。'))
    }))
  }

  const initial = scan()
  async function request(path, method, body) {
    if (path.startsWith('/api/submissions')) return submissions.request(path, method, body)
    await initial
    if (path === '/api/feed') {
      const builtIn = sites.filter((site) => site.status === 'active').map(feedItem)
      return { sites: [...builtIn, ...submissions.feed()] }
    }
    if (path === '/api/audit') return { sites, demos, events, interval: 0, running: false }
    if (method !== 'POST') throw new Error('操作不存在。')
    if (path === '/api/audit/scan') return scan()
    const [route, query] = path.split('?')
    const [, , area, id, action] = route.split('/')
    const site = sites.find((item) => item.id === id)
    if (!site) throw new Error('作品不存在。')
    if (area === 'demo' && demos[id] && action === 'transient') return scan(id)
    if (area === 'demo' && demos[id] && ['break', 'fix'].includes(action)) {
      const broken = action === 'break'
      if (broken === site.broken) return
      site.broken = broken
      site.revision++
      if (site.status === 'ready') site.status = 'paused'
      record(site, '作者更新原站', '版本 ' + site.revision + ' · 等待巡检')
    } else if (area === 'audit' && action === 'restore') {
      const revision = new URLSearchParams(query).get('revision')
      if (site.status !== 'ready' || site.checked_revision !== site.revision || revision !== String(site.revision)) {
        throw new Error('请先核对当前版本的复检结果。')
      }
      site.status = 'active'
      record(site, '恢复分发', '审核员确认版本 ' + site.revision + '，重新进入推荐。')
    } else {
      throw new Error('操作不存在。')
    }
  }
  return { request }
}
