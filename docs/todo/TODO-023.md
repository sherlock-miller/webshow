---
id: 23
slug: library-and-flow-real-covers
title: 网站库、连续逛与大学圈（showcase/library/）接入真实封面与品牌卡展示
status: PLANNED
min_role: R2
branch: task/todo-023-library-and-flow-real-covers
allow:
  - showcase/library/index.html
  - showcase/library/library.js
  - showcase/library/library.css
  - showcase/library/stream.js
  - showcase/library/stream.css
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs
---

# 待办 023：网站库、连续逛与大学圈（`showcase/library/`）接入真实封面与品牌卡展示

## 1. 背景与预期效果
> **前置依赖**：待办 15（`showcase/library/library.js`）、待办 17（`showcase/library/stream.js`, `stream.css`, `test/library.test.mjs`）以及待办 21（`showcase/covers.js` 与 `showcase/library/covers-data.js` 底座）全部合入 `main` 后，由 `R1` 将本单状态翻转为 `READY`。
> **并行优势**：本单白名单与待办 22（选刊接入）**100% 零交集**，解封后可由两个 `R2` 并发推进！

目前网站库聚焦卡（`#spot #art`）、连续逛大卡（`#flow=1`）、大学圈卡片与目录列表条目的左侧图标全部由 `localArt(site, full)` 生成重复的几何花纹。本待办将其接入 `siteCover` 共享渲染器：
1. 网站库聚焦大卡与连续逛（Flow Mode）卡片优先展示原站封面（`og`）、高清标志纸质品牌居中卡（`logo`）或首屏截图（`shot`），未覆盖或加载失败时无感回退 `localArt(site, true)`；
2. 目录列表条目（`.entry .category`）左侧 `30×30` 徽章：当站点有 `logo`（或封面）时优先渲染清晰的同源小标志（带圆角与微边框），否则回退 `localArt(site, false)`；
3. 连续逛预备下一站（`stream.js` `prepare()`）仅在存在同源本地封面时做无副作用的同源预热（**绝不向任何外站发请求**），保持首屏秒开与滑卡流畅。

## 2. 必读上下文文件
- `showcase/covers.js`（查看 `siteCover.render`、`siteCover.resolve` 接口与 DOM 结构）
- `showcase/library/index.html`（严禁破坏 `<!--webshow:...-->` 显式插槽与 CSP 头！）
- `showcase/library/library.js`（查看 `localArt()`、`show(site, art)` 以及 `#grid` 条目渲染代码）
- `showcase/library/stream.js`（查看 `prepare()` 第 145–160 行与 `paint()`）
- `showcase/library/library.css` 与 `showcase/library/stream.css`（查看 `#art`、`.category svg` 与移动端 `aspect-ratio` 规则）
- `test/library.test.mjs`

## 3. 分步详细实施方案
1. **引入封面索引与共享渲染器（`showcase/library/index.html`）**：
   - 在 `<head>` 中 `../network.js` 之后、`campuses.js` 之前加入：
     ```html
     <script defer src="covers-data.js"></script>
     <script defer src="../covers.js"></script>
     ```
   - 严禁修改任何 `<!--webshow:...-->` 插槽注释，保持 `img-src 'self'` CSP 锁死不变。
2. **接入聚焦大卡与列表小图标（`showcase/library/library.js`）**：
   - 改造 `show(site, art)` 中 `#art` 的渲染：
     - 定义回退函数 `fallback = el => { el.innerHTML = art || localArt(site, true) }`；
     - 调用 `siteCover.render(el('art'), site, fallback, { eager: true })`（若 `siteCover` 未定义或未命中则自动走 `fallback`）；
   - 改造目录列表条目（`.entry .category`）的 `30×30` 徽章渲染：
     - 对命中 `kind === 'logo'` 的站点，用 `siteCover.render(badgeHost, site, fallbackMini, { compact: true })` 展示清晰小标志（`onerror` 回退 `localArt(site, false)`）；其余站点保持轻量 `localArt(site, false)` 避免列表页一口气拉取 24 张大图浪费流量。
3. **适配连续逛预加载与滑动手感（`showcase/library/stream.js` + `stream.css` + `library.css`）**：
   - 在 `stream.js` 的 `prepare()` 中：仅当 `site` 没有同源封面时才预先计算 `localArt(site, true)`；当 `site` 有同源封面（`siteCover.resolve(site)` 非空且严格同源）时，可延迟到 `paint()` 渲染（或复用浏览器缓存的同源 `new Image().src = resolvedUrl`，**绝不触碰任何外部域名**）；
   - 在 `library.css` 与 `stream.css` 中：
     - 补充 `#art .site-cover`、`#art .site-cover-img`（`og` 用 `object-position: center`，`shot` 用 `object-position: top center`）、`#art .site-cover--logo` 纸质品牌卡与 `.category .site-logo-mini`（`width:30px; height:30px; object-fit:contain; border-radius:2px; border:1px solid var(--line); background:var(--panel); padding:2px`）样式；
     - **关键移动端细节**：`library.css` 在 `@media(max-width:760px)` 下原先 `#art` 设为 `aspect-ratio: 3.25`（极扁条幅，只适合抽象花纹，截网页截图会严重裁剪！），当 `#art` 内包含真实封面 `.site-cover` 时，在窄屏使用 `:has(.site-cover)` 将 `#art` 调整为舒适的 `aspect-ratio: 1.8`（与卡片 `720×400` 画幅完美对齐，同时在连续逛 `.flow` 模式下保持合理视口占比，不把「打开原站」按钮挤出首屏！）。
4. **补充 Playwright 回归测试（`test/library.test.mjs`）**：
   - 注入测试用 `coversLibrary`（覆盖 `og`、`logo`、`shot` 与坏图降级用例，外加带扩展标志 `ext=1` 但未配 `extBase` 时自动静默降级不发 404 的用例）；
   - 验证网站库聚焦卡、列表小徽章、以及 `#flow=1` 连续逛在桌面（`1280px`）与窄屏（`320px` / `390px`）下渲染正确、零横向溢出、坏图自动回退 `localArt` SVG、且浏览全程外部请求为 `0`。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（不得改动 `showcase/index.html`、`showcase/app.js`、`live/**` 或 `docs/todo/**`）。
- 严禁在连续逛或列表中发起任何第三方外网请求（严守 `img-src 'self'` 与 Playwright 零外联断言）。
- 严禁删改 `test/library.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 23
node --test test/library.test.mjs
```
