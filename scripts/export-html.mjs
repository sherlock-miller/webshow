import { readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { catalog, demoFailures, sampleSubmission } from '../catalog.mjs'
import { siteContent, siteDocument, siteStyles } from '../sites.mjs'
import { createOfflineDemo } from './offline.mjs'
import { createSubmissions } from '../submissions.mjs'
import { samplingPage } from '../sampling.mjs'
import { setupStudio } from '../public/studio.js'
import { submissionChoices } from '../public/choices.js'
import { inspectionDecision, inspectWithRetry } from '../inspection.mjs'

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')

const guide = `
  <dialog id="guide" aria-labelledby="guide-title">
    <form method="dialog">
      <small>WEBSHOW · 离线演示</small>
      <h2 id="guide-title">从一个有趣的网站开始</h2>
      <p>Webshow 帮你发现个人创作者的作品。这个文件收录了五个互动示例，打开就能试。</p>
      <ol>
        <li><strong>动手试一试</strong>拖动「轨道实验室」的滑块，观察卫星快慢的变化。点「单独打开作品」可以在新标签页体验。</li>
        <li><strong>找到喜欢的作品</strong>打开「主题合集」，选「设计工具箱」，点「随机看看」换一个工具。也可以点「全部」，搜索「手机 采样」。</li>
        <li><strong>让第六个作品登场</strong>在「投稿」里点「填入示例」，提交后点「去审核」。打开作品，选择 4 Hz，核对观测频率为 1 Hz。审核通过后，回到「投稿」点「查看作品」。</li>
        <li><strong>看看故障怎么处理</strong>到「巡检台」发布故障更新，再点「立即巡检」。作品会暂停推荐。发布修复、再次巡检并确认恢复后，作品重新出现。</li>
      </ol>
      <p>刷新会清空演示投稿、故障和巡检记录。浏览器允许时会保留五个内置作品的收藏。手动填写的外站链接只有在点击时才会联网。</p>
      <button class="primary">继续体验</button>
    </form>
  </dialog>`

const guideStyle = `
  #guide-open { background: none; border: 0; padding: 9px 0; color: var(--accent); display: flex; }
  #guide-open svg { width: 15px; }
  #guide-open .guide-caption { width: auto; height: auto; background: none; }
  #guide { width: min(470px, 92vw); max-height: 90vh; padding: clamp(20px, 4vw, 32px); background: var(--surface); color: var(--text); border-radius: 16px; border: 1px solid var(--line); }
  #guide::backdrop { background: rgba(6,7,11,.76); }
  #guide small { color: var(--accent); font-size: 12px; letter-spacing: .1em; }
  #guide h2 { margin: 10px 0; font-size: 24px; letter-spacing: -.04em; }
  #guide p, #guide li { color: #c3c5ce; line-height: 1.7; font-size: 14px; }
  #guide ol { padding-left: 21px; }
  #guide li { margin: 11px 0; padding-left: 4px; }
  #guide li::marker { color: var(--accent); }
  #guide strong { display: block; color: var(--text); }
  #guide p:last-of-type { font-size: 12px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 14px; }
  #guide button { width: 100%; justify-content: center; margin-top: 5px; }
  @media (max-width: 380px) { .header-inner { gap: 10px; } #guide-open { gap: 4px; } }
  @media (max-width: 350px) { #guide-open span { display: none; } #guide-open { padding-inline: 4px; } }
`

export async function buildHTML() {
  const [template, css, studioCSS, app, license] = await Promise.all([
    read('public/index.html'), read('public/style.css'), read('public/studio.css'), read('public/app.js'), read('LICENSE'),
  ])
  const pages = Object.fromEntries(catalog.map((site) => {
    const states = demoFailures[site.id] ? [false, true] : [false]
    return [site.id, states.map((broken) => siteContent(site, { broken }))]
  }))
  const data = JSON.stringify({
    catalog, pages, styles: siteStyles, demos: demoFailures, sample: sampleSubmission, samplingPage,
  }).replaceAll('<', '\\u003c')
  const imports = ["import { setupStudio } from './studio.js'", "import { submissionChoices } from './choices.js'"]
  if (imports.some((line) => !app.includes(line))) throw new Error('请检查离线版入口依赖。')
  const entry = imports.reduce((text, line) => text.replace(line, ''), app).trimStart()
  if (/^\s*import\s/m.test(entry)) throw new Error('离线版还有未打包的入口依赖。')
  const actions = template.match(/<!-- service-actions -->[\s\S]*?<!-- \/service-actions -->/)?.[0]
  if (!actions) throw new Error('找不到服务版下载入口。')
  const script = `
    const submissionChoices = ${JSON.stringify(submissionChoices)}
    ${setupStudio.toString()}
    globalThis.webshowOffline = (${createOfflineDemo.toString()})(${data}, {
      siteDocument: ${siteDocument.toString()}, createSubmissions: ${createSubmissions.toString()},
      inspectWithRetry: ${inspectWithRetry.toString()},
      inspectionDecision: ${inspectionDecision.toString()},
    })
    document.getElementById('guide-open').onclick = () => document.getElementById('guide').showModal()
    document.querySelector('.brand').onclick = () => openTab('discover')
    ${entry}
  `.replace(/<\/script/gi, '<\\/script')
  const replacements = [
    ['<title>Webshow · 发现独立网站</title>', '<title>Webshow · 发现独立网站 · 离线演示</title>'],
    ['<link rel="stylesheet" href="/style.css">', `<style>\n${css}${guideStyle}</style>`],
    ['<link rel="stylesheet" href="/studio.css">', `<style>\n${studioCSS}</style>`],
    ['  <script src="/app.js" type="module"></script>', ''],
    ['class="brand" href="/"', 'class="brand" href="#"'],
    [actions, `<button class="local" id="guide-open" aria-label="演示指南" aria-haspopup="dialog">
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/></svg><span class="guide-caption">演示指南</span>
      </button>`],
    ['每次遇见一个网站，打开就是作者的原站。', '离线体验五个互动网站，在预览里就能直接操作。'],
    ['在新标签页打开作者原站', '在新标签页打开示例作品'],
    ['打开作者原站', '单独打开作品'],
    ['检查原站的核心功能、复核新版本和恢复推荐。', '离线检查文件内的五个示例。刷新页面可重置巡检演示。'],
    ['</body>', `${guide}
  <noscript>请使用浏览器打开此 HTML 文件，并允许 JavaScript 运行。</noscript>
  <script type="module">${script}</script>
</body>`],
  ]
  let html = template
  for (const [token, replacement] of replacements) {
    if (!html.includes(token)) throw new Error('找不到导出模板内容：' + token)
    html = html.replace(token, () => replacement)
  }
  return html.replace('<!doctype html>', `<!doctype html>\n<!--\n${license}-->`)
}

if (import.meta.main) {
  const output = new URL('../Webshow.html', import.meta.url)
  const html = await buildHTML()
  const previous = await readFile(output, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (html !== previous) {
    const temp = new URL('../.Webshow-' + crypto.randomUUID() + '.tmp', import.meta.url)
    try {
      await writeFile(temp, html, { encoding: 'utf8', flag: 'wx' })
      await rename(temp, output)
    } catch (error) {
      await unlink(temp).catch(() => {})
      throw error
    }
  }
  console.log('Webshow.html · ' + Buffer.byteLength(html) + ' bytes · ' + (html === previous ? '已是最新' : '已更新'))
}
