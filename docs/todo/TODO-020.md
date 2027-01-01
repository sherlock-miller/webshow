---
id: 20
slug: offline-cover-collector
title: 离线三阶封面采集与无头截图兜底引擎（collect-covers.mjs）
status: READY
min_role: R2
branch: task/todo-020-offline-cover-collector
allow:
  - scripts/collect-covers.mjs
  - test/collect-covers.test.mjs
verify:
  - node --test test/collect-covers.test.mjs
---

# 待办 020：离线三阶封面采集与无头截图兜底引擎（`collect-covers.mjs`）

## 1. 背景与预期效果
目前 WebShow 网站库、连续逛与正式服发现页使用基于域名哈希的统一几何花纹或纯色块作为卡片配图，缺乏对原站真实面貌的直观传达。按产品说明书与架构决策 `ADR-06`，我们需要一套**零新增 npm 依赖**（直接复用仓库既有 `playwright` 与 Node.js 24 内置模块）的离线封面采集与截图兜底引擎，为后续全站接入真实封面提供安全、可复现、支持增量续传的数据管线。

完成后，执行 `node scripts/collect-covers.mjs` 可对指定站点集合按严格三阶优先级完成采集、校验、WebP 重编码与索引输出：
1. **一级（`og`）**：原站大尺寸预览图（`og:image` / `twitter:image` 等，原始宽 ≥ 400px 且高 ≥ 200px）→ 居中裁切重编码为 `720×400`（严格 `1.8:1`）WebP；
2. **二级（`logo`）**：若无合格大图，提取原站高清标志（`apple-touch-icon` / SVG Logo / 短边 ≥ 64px 图标 / Web App Manifest 图标）→ 在无外网沙盒中安全光栅化为 `256×256` 透明底 WebP（绝不落盘原站原始 SVG，彻底杜绝 SVG XSS）；
3. **三级（`shot`）**：若前两级均缺失或不合格，启动隔离无头浏览器以 `1280×720` 视口打开原站截取首屏，过滤空白页与典型 4xx/5xx 错误拦截页后缩放为 `720×400` WebP；
4. **终极兜底**：抓取超时、SSRF 拒绝或拦截失败时跳过该站不写脏索引，由前端无感回退既有本地矢量图。

## 2. 必读上下文文件（仅需阅读以下文件，免全仓扫描）
- `live/probe.mjs`（第 1–95 行，参考 `publicAddress`、`externalURL` 的公网 IPv4 SSRF 校验标准——注意本待办禁止修改 `live/probe.mjs`，可在 `scripts/collect-covers.mjs` 中直接导入复用其导出函数 `publicAddress`、`externalURL`）
- `showcase/picks.js`、`showcase/library/campuses.js`、`showcase/library/sites.js`（只读查看三类数据源的读取方式，可参考 `live/directory.mjs` 第 15–35 行）
- `docs/blueprint/02-architecture-and-roadmap.md`（`ADR-06` 与第 2.5 节封面索引格式）

## 3. 分步详细实施方案

### 第一步：模块导出与命令行接口（`scripts/collect-covers.mjs`）
同时提供可测试的纯模块导出函数与 CLI 入口（通过 `import.meta.main` 判断）：
- 导出函数：
  - `coverFileName(url)`：返回 `createHash('sha256').update(url).digest('hex').slice(0, 16) + '.webp'`（严格匹配 `/^[a-f0-9]{16}\.webp$/`）。
  - `extractCandidates(html, pageUrl)`：从 HTML 中提取有序的 `{ og: string[], logos: Array<{ url: string, score: number, isSvg: boolean }>, themeColor: string | null }`。
    - `og` 候选顺序：`meta[property="og:image:secure_url"]` → `meta[property="og:image"]` → `meta[name="twitter:image"]` → `meta[name="twitter:image:src"]` → `link[rel="image_src"]`。
    - `logos` 候选顺序并按尺寸打分：`link[rel~="apple-touch-icon"]`、`link[rel="icon"][type="image/svg+xml"]`、`link[rel~="icon"]`（解析 `sizes="192x192"` 等尺寸优先高分辨率）、以及检测到的 `link[rel="manifest"]` 地址。
    - `themeColor`：解析 `meta[name="theme-color"]`，仅接受合法 6 位或 3 位十六进制颜色并规范化为 `#rrggbb`。
  - `collectSiteCover(url, options)`：执行单站三阶采集（`og` → `logo` → `shot`），返回 `{ ok: true, kind, file, bg, captured, bytes, width, height }` 或 `{ ok: false, reason }`。
  - `writeCoverIndex(indexPath, { varName, base, extBase, items })`：将映射按 URL 字典序稳定写出为 `const <varName> = <JSON>\n`（校验序列化结果不含 `<` 或 `>`，防 HTML 注入，写临时文件后原子 `rename`）。
- CLI 参数支持：
  - `--scope picks|campuses|seeds|all`（支持逗号组合，如 `picks,campuses,seeds`；`seeds` 取 `sites.js` 前 600 条带 `note` 或前 600 条首屏高优站）
  - `--out-dir <path>`（默认 `showcase/covers`）
  - `--index <path>`（与 `--var-name`、`--base`、`--ext-base`、`--ext-tier` 配套；支持按 `picks` 自动写 `showcase/covers-data.js`，按 `campuses`/`seeds`/`all` 自动写 `showcase/library/covers-data.js`）
  - `--limit <N>`（测试或分批运行时限制最多处理条数）
  - `--concurrency <N>`（默认 `3`，限制范围 `1..8`）
  - `--max-age <days>`（默认 `90`：若已有索引记录且 `captured` 距今未满 `max-age` 天且目标 `.webp` 文件存在非空，则直接跳过实现增量续传）
  - `--report <path>`（默认 `.verification/cover-report.json`，记录总数、跳过数、og/logo/shot 各自命中数与失败明细）

### 第二步：SSRF 防护、资源下载与无外网沙盒 WebP 重编码
1. **SSRF 强制校验（默认生产开启）**：
   - 导入 `live/probe.mjs` 的 `externalURL` 与 `publicAddress`；
   - 每次下载目标页 HTML、Manifest 或候选图片前，均先校验 `externalURL(rawUrl)`（仅允许 `https:`、禁止凭据与非法端口），DNS 解析全部 IPv4 并校验 `addresses.every(publicAddress)`，直连已校验 IPv4 并设置 `Host` 与 TLS `servername`，重定向最多 `3` 跳（每跳重新走 SSRF 校验）；
   - 下载体积上限：HTML `512 KiB`、Manifest `64 KiB`、图片 `4 MiB`；单次请求超时 `8000ms`；
   - 仅在内部编程调用显式传入 `{ allowUnsafeForTest: true }` 时放行本地 `http://127.0.0.1` 测试桩（**禁止暴露为不安全默认行为，且 CLI 不提供跳过校验的默认开启**）。
2. **共享隔离空白沙盒页解码与重编码（零新增 npm 依赖）**：
   - 复用 Playwright Chromium（支持 `process.env.WEBSHOW_BROWSER_CHANNEL || undefined`），创建一个专用空白页 `about:blank` 并拦截其所有外部网络请求（`page.route('**/*', r => r.abort())`）；
   - 将下载到的图片 Buffer 编码为 `data:<mime>;base64,...` 传入沙盒页，通过 `new Image()` 加载到 `<canvas>` 完成安全解码（浏览器对 `<img src="data:image/svg+xml;...">` 强制禁用脚本与外联请求，可安全光栅化 SVG Logo）：
     - **Tier 1 (`og`) 合格判定**：`naturalWidth >= 400 && naturalHeight >= 200` 且宽高比 `0.7 <= w/h <= 3.5`；按居中 `cover` 裁切绘制到 `720×400` Canvas，导出 `image/webp`（先尝试质量 `0.80`，若字节数 `> 80 * 1024` 则降为 `0.68` 重试，超过 `120 * 1024` 视为不合格）；
     - **Tier 2 (`logo`) 合格判定**：若为 SVG 或 `naturalWidth >= 64 && naturalHeight >= 64`（剔除模糊 16px/32px favicon）；等比缩放至最大边 `208px` 居中绘制在 `256×256` 透明底 Canvas，导出 `image/webp`（质量 `0.85`，上限 `32 * 1024`）；若页面未提供合法 `theme-color`，按规范默认底色 `#f5f2ea`（或从非透明边缘采样柔化后的合法 `#rrggbb`）；
3. **Tier 3 (`shot`) 无头首屏截图兜底**：
   - 当 Tier 1 与 Tier 2 均无合格结果时，在隔离无痕 `BrowserContext`（`viewport: { width: 1280, height: 720 }`, `deviceScaleFactor: 1`, `reducedMotion: 'reduce'`, `acceptDownloads: false`）中打开目标页；
   - 拦截所有子请求：非 `https:` 直接中止，且对每个请求 hostname 做公网 IPv4 校验（测试桩模式放行同源 `127.0.0.1`），防止页面内嵌内网探测；
   - `goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 })`，等待最多 `1800ms` 供首屏渲染，随后做有效画面检查：
     - 若 HTTP 状态 `>= 400`，或标题匹配明显拦截/错误页（如 `Just a moment...`、`Access Denied`、`403 Forbidden`、`502 Bad Gateway`、`404 Not Found`），判定截图无效；
     - 截取首屏后通过空白沙盒 Canvas 缩放裁切为 `720×400` WebP（优先顶部对齐 `y=0` 避免截断站头导航，质量 `0.78`，若 `> 85 KiB` 降质 `0.65` 重试，超过 `120 KiB` 放弃）；
     - 像素方差检查：在 Canvas 上采样网格像素，若全图几乎纯单色（白屏/黑屏死页）则判定失败放弃。

### 第三步：编写完整自动化测试（`test/collect-covers.test.mjs`）
使用 Node 内置 `node:test` + `node:http` 本地测试桩 + 临时目录（`mkdtempSync`，`t.after` 清理）验证以下 6 个核心场景：
1. **Tier 1 命中（`og`）**：桩页提供 `800×450` `og:image` → 成功输出 `kind === 'og'`、存在合规 WebP 文件（验证 RIFF/WEBP 文件头与大小 `<= 120 KiB`）；
2. **Tier 2 降级命中（`logo` + SVG XSS 消毒）**：桩页的 `og:image` 尺寸过小（`120×60`），同时提供带 `<script>window.pwned=1</script>` 的 SVG 图标与 `theme-color: #224466` → 拒绝小 `og:image`，命中 `kind === 'logo'`，输出 `256×256` WebP（确认落盘文件为纯二进制 WebP 而非 SVG，且不含 `<script>`）；
3. **Tier 3 截图兜底（`shot`）**：桩页无 `og:image` 且仅有 `16×16` 小图标，但首屏有丰富排版内容 → 降级触发无头截图，命中 `kind === 'shot'`，输出 `720×400` WebP；
4. **错误页/白屏过滤**：桩页返回 `500` 或纯白空白页 → 返回 `{ ok: false }`，不写入索引；
5. **SSRF 默认拦截**：不开启测试桩模式时，对 `http://127.0.0.1:...`、`https://127.0.0.1/`、`https://169.254.169.254/latest/meta-data/`、`https://localhost/` 全部拒绝且不建立网络连接；
6. **增量缓存与索引格式**：已存在 90 天内有效索引项与 `.webp` 文件时再次运行应直接跳过（`skipped === 1`），且导出的索引 JS 文件可被安全 `JSON.parse`、不含 `<` 或 `>`。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（**禁止改动 `live/probe.mjs`、`package.json`、`showcase/**` 或 `docs/todo/**`**）。
- 严禁新增任何第三方 npm 依赖（仅允许 Node.js 24 内置模块与已有 `playwright`）。
- 禁止在仓库中留下任何测试生成的 `.webp` 或 `.verification/` 临时文件。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 20
node --test test/collect-covers.test.mjs
```
