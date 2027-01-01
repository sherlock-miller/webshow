---
id: 22
slug: showcase-picks-real-covers
title: 公开选刊（showcase/）接入原站封面、纸质品牌卡与截图展示
status: PLANNED
min_role: R2
branch: task/todo-022-showcase-picks-real-covers
allow:
  - showcase/index.html
  - showcase/app.js
  - showcase/style.css
  - test/showcase.test.mjs
verify:
  - node --test test/showcase.test.mjs
---

# 待办 022：公开选刊（`showcase/`）接入原站封面、纸质品牌卡与截图展示

## 1. 背景与预期效果
> **前置依赖**：待办 15（`showcase/app.js`）、待办 16（`showcase/index.html`, `showcase/app.js`, `showcase/style.css`, `test/showcase.test.mjs`）以及待办 21（`showcase/covers.js` 与 `covers-data.js` 底座）全部合入 `main` 后，由 `R1` 将本单状态翻转为 `READY`。

公开选刊的焦点主卡（`#picture`）与下方目录网格卡（`#cards button > span`）目前一律调用 `printFor(pick.id)` 渲染手绘几何 SVG。本待办将其接入待办 21 建立的 `siteCover` 共享渲染器：
- 优先呈现原站真实封面（`og`）、高清标志纸质品牌居中卡（`logo`）或首屏截图（`shot`）；
- 当某条选刊尚未采集封面、图片加载失败（`onerror`）或显式标记 `artMode: 'print'` 时，无感回退至原有的 `printFor(pick.id)`，绝不出现裂图或布局跳动；
- 严格满足现有 `1.8:1` 题图画幅测试、320px–1707px 零溢出与 0 第三方外联请求铁律。

## 2. 必读上下文文件
- `showcase/covers.js`（查看 `siteCover.render(container, site, fallbackFn, options)` 签名与 DOM 类名）
- `showcase/index.html`（重点确认 `<!--webshow:...-->` 显式插槽位置，严禁破坏插槽！）
- `showcase/app.js`（查看 `artwork(element, pick, prefix)`、缩略卡构建循环与 `show(p)`）
- `showcase/style.css`（查看 `.picture` 与 `#cards button > span` 的宽高比与定位规则）
- `test/showcase.test.mjs`（查看 `1.8:1` 比例断言与零外部请求拦截）

## 3. 分步详细实施方案
1. **引入封面索引与渲染脚本（`showcase/index.html`）**：
   - 在 `<head>` 中 `prints.js` 之后、`app.js` 之前加入：
     ```html
     <script defer src="covers-data.js"></script>
     <script defer src="covers.js"></script>
     ```
   - **严禁触碰** `<!--webshow:public-comments-start-->`、`<!--webshow:live-head-slot-->`、`<!--webshow:public-friends-start-->`、`<!--webshow:edition-label-start-->` 等插槽注释；
   - 保持 `<meta http-equiv="Content-Security-Policy" ...>` 不放宽（仍为 `img-src 'self' data:`）。
   - 页脚说明文案可将 `题图由本站绘制` 调整为更准确的 `优先展示原站公开封面或页面预览，缺失时使用本站绘制题图`（严禁改动 `<!--webshow:edition-label-...-->` 区间）。
2. **改造 `artwork()` 渲染管线（`showcase/app.js`）**：
   - 改造 `artwork(element, pick, prefix, eager = false)`：
     ```js
     const fallbackArt = (el, pick, prefix) => {
       el.innerHTML = printFor(pick.id, prefix)
     }
     const artwork = (element, pick, prefix, eager = false) => {
       if (typeof siteCover !== 'undefined' && siteCover.render(element, pick, el => fallbackArt(el, pick, prefix), { eager })) {
         return
       }
       fallbackArt(element, pick, prefix)
     }
     ```
   - 焦点大卡 `show(p)` 调用 `artwork($('picture'), p, 'cover', true)`（`eager = true` 保证首屏大图优先加载），底部缩略网格卡调用 `artwork(picture, item, 'tile-' + item.id, false)`（默认 `loading="lazy"` 节省带宽）。
3. **补充纸质选刊三形态封面样式（`showcase/style.css`）**：
   - `.site-cover` 绝对铺满 `.picture` 与 `#cards button > span` 容器（`position:absolute; inset:0; width:100%; height:100%; display:block; overflow:hidden`）；
   - `.site-cover--og .site-cover-img`：`width:100%; height:100%; object-fit:cover; object-position:center; display:block`；
   - `.site-cover--shot .site-cover-img`：`width:100%; height:100%; object-fit:cover; object-position:top center; display:block`，外加极淡内描边（`box-shadow:inset 0 0 0 1px rgba(28,27,24,.09)`）使白底网页截图与暖纸边框自然分界；
   - `.site-cover--logo`（纸质品牌居中卡）：柔和底色（`background:color-mix(in srgb, var(--cover-bg, #f5f2ea) 16%, var(--paper))` 并提供纯色降级 `background:var(--paper)`）、细腻点阵/边框质感，居中放置 `.site-logo-badge`（白色微阴影圆角徽章，焦点卡 `88px–104px`、缩略卡按容器自适应 `clamp(44px, 34%, 64px)`），内部 `img` 采用 `object-fit:contain`，下方小号等宽域名水印 `.site-logo-host` 单行省略不换行；
   - 确认在 `1707px / 1280px / 768px / 390px / 320px` 全视口下 `#cards button > span` 严格保持 `1.8:1`（误差 `< 0.02`）且零横向溢出。
4. **补充 Playwright 回归测试（`test/showcase.test.mjs`）**：
   - 利用 Playwright `page.addInitScript` 注入测试用的同源 `coversPicks` 数据（分别模拟 `og`、`logo`、`shot` 以及一个指向不存在本地文件的坏图用例）：
     - 断言 `og` 与 `shot` 渲染 `.site-cover-img` 且 `src` 为同源路径、无任何外部网络请求；
     - 断言 `logo` 渲染 `.site-cover--logo` 纸质品牌卡与 `.site-logo-badge`；
     - 断言坏图触发 `onerror` 后自动降级回 `svg`（`printFor`），页面无 `pageerror` 或未处理裂图；
     - 断言所有卡片在 `320px` 与 `1280px` 下依然满足 `1.8:1` 画幅且零横向溢出。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（不得触碰 `showcase/library/**`、`live/**` 或 `docs/todo/**`）。
- 严禁破坏 `showcase/index.html` 的显式插槽注释或引入任何外部图片/脚本请求。
- 严禁删改 `test/showcase.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 22
node --test test/showcase.test.mjs
```
