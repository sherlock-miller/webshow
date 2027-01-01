---
id: 21
slug: cover-contract-renderer-and-binary-serving
title: 四方静态封面契约升级、showcase/covers.js 共享渲染器与二进制分发底座
status: PLANNED
min_role: R1
branch: task/todo-021-cover-contract-renderer-and-binary-serving
allow:
  - showcase/covers.js
  - showcase/covers-data.js
  - showcase/library/covers-data.js
  - live/directory.mjs
  - live/server.mjs
  - scripts/package-live.mjs
  - scripts/verify-gate.mjs
  - test/showcase.test.mjs
  - test/library.test.mjs
verify:
  - node --test test/showcase.test.mjs
  - node --test test/library.test.mjs
  - node --test test/live-boundaries.test.mjs
---

# 待办 021：四方静态封面契约升级、`showcase/covers.js` 共享渲染器与二进制分发底座

## 1. 背景与预期效果
> **前置依赖**：建议在待办 13（改动 `live/directory.mjs`）、待办 16（改动 `test/showcase.test.mjs`）、待办 17（改动 `test/library.test.mjs`）合入 `main` 后，由 **`R1`** 执行，避免跨分支白名单重叠。

本待办按架构决策 `ADR-06` 一次性打通全站真实封面体系的核心底座（`L0`/`L1`）：
1. 新增共享前端渲染器 `showcase/covers.js`（`siteCover`）与初始静态索引文件 `showcase/covers-data.js`、`showcase/library/covers-data.js`；
2. 升级四方静态清单校验（`live/directory.mjs`、`scripts/package-live.mjs`、`scripts/verify-gate.mjs`、`test/showcase.test.mjs`、`test/library.test.mjs`）：放行 `covers.js`、`covers-data.js`、`library/covers-data.js` 以及受控图片目录 `showcase/covers/`（**严格锁死目录内只允许 `/^[a-f0-9]{16}\.webp$/` 且单文件 `<= 120 KiB`**，以后批量刷新图片无需再改任何代码）；
3. 修复 `live/server.mjs` 与 `scripts/package-live.mjs` 原先按 `utf8` 文本读取静态文件的限制，原生支持 `.webp` 二进制安全读取、SHA-256 打包与同源分发；
4. 在 `live/server.mjs` 预留 `WEBSHOW_COVERS_DIR` 环境变量支持，将外部独立媒体目录安全只读映射至 `/media/covers/<hash16>.webp`（支持未来 1.35 万全库扩展而不撑爆主代码 Git 仓库）。

## 2. 必读上下文文件
- `showcase/network.js`（参考 `siteNetwork` 的零依赖 IIFE 模块封装风格与数据合并方式）
- `live/directory.mjs`（查看 `directoryFiles` 数组）
- `live/server.mjs`（第 15–135 行与第 180–215 行：`types` 映射、`staticFiles()`、`configFromEnv()` 与静态响应头）
- `scripts/package-live.mjs`（第 1–69 行：注意第 46 行目前用 `utf8` 读所有文件并替换 `\r\n`，二进制 `.webp` 必须改用 `Buffer`！）
- `scripts/verify-gate.mjs`（第 55–85 行 `EXPECTED_SHOWCASE_ROOT` / `EXPECTED_SHOWCASE_LIBRARY` 与第 235–265 行四方校验）
- `test/showcase.test.mjs`（第 10–18 行）与 `test/library.test.mjs`（第 19–22 行）

## 3. 分步详细实施方案

### 第一步：实现共享封面渲染模块（`showcase/covers.js`）与初始空索引
1. 创建初始空索引文件（格式严格纯数据，零 `<`/`>`）：
   - `showcase/covers-data.js`：`const coversPicks = {"v":1,"base":"covers/","extBase":"","items":{}}\n`
   - `showcase/library/covers-data.js`：`const coversLibrary = {"v":1,"base":"../covers/","extBase":"","items":{}}\n`
2. 实现 `showcase/covers.js`，暴露全局常量 `siteCover`：
   - 启动时读取全局 `coversPicks` 与 `coversLibrary`（若已定义），合并至内部 `Map<url, { kind, file, bg, captured, ext, base, extBase }>`；校验每条记录：`kind` 必须为 `'og' | 'logo' | 'shot'`、`file` 必须匹配 `/^[a-f0-9]{16}\.webp$/`、`bg` 匹配 `/^#[0-9a-f]{6}$/i`（不合法回退 `#f5f2ea`）。
   - 解析同源图片 URL `resolve(site)`：
     - 支持 `site.cover`（正式服动态作品对象 `{ kind, url, bg }`，仅接受同源相对路径 `/media/covers/...`）或按 `site.url` 查静态索引；
     - 若条目带扩展标志 `ext === 1`：优先读取 `window.webshowCoverExtBase || entry.extBase`（校验必须是同源相对路径如 `/media/covers/`，绝不允许 `https://` 外站地址！），未配置时直接返回 `null`（优雅回退，不发 404 请求！）；
     - 否则返回 `entry.base + entry.file`。
   - 提供统一渲染入口 `render(container, site, fallbackFn, options = {})`：
     - `options` 支持 `{ eager: false, compact: false, allowPrintOverride: true }`；
     - 若 `allowPrintOverride && site.artMode === 'print'` 或 `resolve(site)` 返回 `null`，直接执行 `fallbackFn(container)` 并返回 `false`；
     - 命中 **`og` / `shot`**：
       - 创建包装节点 `<span class="site-cover site-cover--<kind>">`，内部放 `<img class="site-cover-img" alt="" decoding="async">`（`loading = eager ? 'eager' : 'lazy'`，`src = resolvedUrl`），容器背景色设为 `entry.bg`；
       - 绑定一次性 `img.onerror`：触发时立即清空容器并调用 `fallbackFn(container)`，绝不留裂图或死循环；
     - 命中 **`logo`**（纸质品牌居中卡）：
       - 当 `compact === true`（用于网站库 3 列列表条目左侧 30px 小徽章）时：直接渲染轻量 `<img class="site-logo-mini" alt="" loading="lazy" decoding="async">`，`onerror` 回退 `fallbackFn`；
       - 当 `compact === false`（焦点大卡/选刊缩略卡/连续逛大卡）时：渲染 `.site-cover.site-cover--logo` 纸质品牌卡，设置柔和底色变量 `--cover-bg: <bg>`，中间放 `.site-logo-badge` 包裹 `<img>`（等比 `object-fit: contain` 不拉伸），下方配单行纯文本域名水印 `<span class="site-logo-host"><bdi>hostname</bdi></span>`（全部用 `textContent`，零 `innerHTML` 拼接！），`img.onerror` 同样无缝回退 `fallbackFn`。
   - 提供辅助判定 `has(site)` 供调用方判断是否命中真实封面。

### 第二步：升级四方静态目录清单与二进制打包分发（`L0`/`L1`）
1. **`live/directory.mjs`**：
   - 将 `'covers.js'`、`'covers-data.js'`、`'library/covers-data.js'` 加入 `directoryFiles`；
   - 导出辅助函数 `coverFiles()`：扫描 `showcase/covers/`（目录不存在时返回空数组），严格校验目录内所有文件均满足 `/^[a-f0-9]{16}\.webp$/` 且单文件 `<= 122880` 字节（发现非法文件名、子目录或超限文件立即抛错！），返回排序后的 `'covers/<name>'` 列表。
2. **`scripts/package-live.mjs`**：
   - 将 `...coverFiles().map(n => 'showcase/' + n)` 纳入发布包 `names` 清单；
   - **关键修复**：按后缀区分文本与二进制文件（`.webp`、`.png` 属于二进制），二进制文件使用 `readFileSync(path)`（返回 `Buffer`，**严禁传 `'utf8'` 和 `.replaceAll('\r\n', '\n')`！**），写盘与计算 `sha(body)` 均直接基于 `Buffer` 原始字节。
3. **`live/server.mjs`**：
   - `types` 增加 `webp: 'image/webp'` 与 `png: 'image/png'`；
   - `add()` 仅对文本类型（`html/js/css/svg/txt`）追加 `'; charset=utf-8'`，对二进制图片直接设 `Content-Type: image/webp`（不加 charset）；
   - `staticFiles()` 加载 `directoryFiles` 与 `coverFiles()`，二进制文件使用 `readFileSync(url)`（Buffer）挂载至 `/showcase/covers/<file>`；
   - 在 `configFromEnv()` 中新增可选环境变量 `WEBSHOW_COVERS_DIR`（经 `resolve` 规范化）；请求匹配 `/media/covers/<file>`（严格正则 `/^\/media\/covers\/([a-f0-9]{16}\.webp)$/`）时，优先检查 `config.coversDir` 中对应文件并流式/Buffer 只读返回（带 `Cache-Control: public, max-age=604800, immutable`、`X-Content-Type-Options: nosniff`、`Cross-Origin-Resource-Policy: same-origin`），不存在返回 `404`。
4. **`scripts/verify-gate.mjs` + `test/showcase.test.mjs` + `test/library.test.mjs`**：
   - 四方清单同步加入 `covers.js`、`covers-data.js`、`library/covers-data.js`，且允许 `showcase/covers` 目录存在（若存在则逐项校验仅含 `/^[a-f0-9]{16}\.webp$/` 且单文件 `<= 120 KiB`）；
   - 在 `test/showcase.test.mjs` 中增加对 `covers-data.js` 与 `covers.js` 的格式、零 `<`/`>`、以及 `siteCover` 降级行为的回归测试；在 `test/library.test.mjs` 中同步校验 `library/covers-data.js`。

## 4. 严禁触碰的边界与红线
- 本待办暂不修改 `showcase/index.html`、`showcase/app.js`、`showcase/library/index.html`、`showcase/library/library.js`（由待办 22、23 并行接入，确保白名单正交）。
- 严禁放宽任何 CSP 头（`img-src 'self'` 保持锁死，绝不添加 `https:`）。
- 严禁删改任何既有测试断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 21 --full
node scripts/package-live.mjs
```
