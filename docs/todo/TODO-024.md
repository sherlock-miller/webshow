---
id: 24
slug: live-works-dynamic-covers-and-takedown
title: 正式服作品动态封面存储、安全路由、发现页渲染与审核撤下闭环
status: PLANNED
min_role: R1
branch: task/todo-024-live-works-dynamic-covers-and-takedown
allow:
  - live/works.mjs
  - live/api.mjs
  - live/server.mjs
  - live/admin.mjs
  - live/public/discovery.js
  - live/public/main.css
  - test/live-browser.test.mjs
  - test/live-boundaries.test.mjs
verify:
  - node --test test/live-browser.test.mjs
  - node --test test/live-boundaries.test.mjs
---

# 待办 024：正式服作品动态封面存储、安全路由、发现页渲染与审核撤下闭环

## 1. 背景与预期效果
> **前置依赖**：待办 14（`live/public/discovery.js`, `main.css`, `test/live-browser.test.mjs`）、待办 18（`live/public/main.css`, `test/live-browser.test.mjs`）、待办 19（`live/admin.mjs`, `test/live-boundaries.test.mjs`）以及待办 21（`live/server.mjs` 二进制图片路由基础）全部合入 `main` 后，由 **`R1`** 执行（若需进一步减轻单次改动量，执行前可由 `R1` 拆分为「后端路由与管理 CLI」和「发现页 UI」两单）。

目前正式服（`live/`）发现页对所有外部作品（`site.external === true`）仅渲染统一 CSS 色块 + 域名文字海报，无法展现作品真实封面或首屏预览。本待办严格按 `ADR-05`（只增不毁，不升数据库版本号）与 `ADR-06` 打通正式服动态作品封面的完整闭环：
1. **持久化存储与运维绑定**：正式服作品封面以 `.webp` 存放在 `<dataRoot>/covers/<workId>-r<rev>.webp`（不污染代码目录，天然纳入日常备份），元数据可选记录于 `works.data.cover`；提供 `webshow-admin set-cover <workId> <kind> <webpPath> [bg]` 与 `webshow-admin clear-cover <workId>` 供离线采集脚本/运维安全写入（阿里云低配 ECS 主进程不跑无头 Chromium，防 OOM）；
2. **安全只读路由**：`live/server.mjs` 开放 `/media/covers/works/<file>` 只读同源路由，严格白名单正则校验文件名、禁止路径穿越、输出 `Content-Type: image/webp`、`X-Content-Type-Options: nosniff`、`Cross-Origin-Resource-Policy: same-origin`；
3. **发现页真实展示与无缝降级**：`live/public/discovery.js` 对带有效 `cover` 的外部作品在焦点视窗（`#frame`）与缩略卡片（`.tile`）优先渲染原站封面/纸质品牌居中卡/首屏截图；缺失或 `onerror` 自动回退原有海报；
4. **版权与作者主权撤下闭环**：新增 `POST /api/works/:id/cover/clear`（仅限 `reviewer` 或已认领且在有效期的 `author`），一键清空 `works.data.cover` 并删除对应 `.webp` 文件，记录 `history` 与 `events` 审计日志。

## 2. 必读上下文文件
- `live/works.mjs`（查看 `workData()`、`feed()`、`privateWork()` 与权限校验模式）
- `live/api.mjs`（查看写接口路由、CSRF/Origin 校验与角色检查）
- `live/server.mjs`（查看待办 21 已加的 `/media/covers/` 路由与 `dataRoot` 目录传递）
- `live/admin.mjs`（查看命令行子命令分发结构）
- `live/public/discovery.js`（第 95–135 行 `artwork(site)`、`frame(site)` 及卡片网格渲染）
- `live/public/main.css`（查看 `#frame`、`.art`、`.tile` 样式）
- `test/live-boundaries.test.mjs` 与 `test/live-browser.test.mjs`

## 3. 分步详细实施方案

### 第一步：数据结构校验、清理接口与 CLI 工具（`live/works.mjs` + `live/api.mjs` + `live/admin.mjs`）
1. **封面元数据规范校验（`live/works.mjs`）**：
   - 合法 `cover` 对象格式：`{ kind: 'og'|'logo'|'shot', file: '<file>', bg: '#rrggbb', captured: 'YYYY-MM-DD' }`，其中 `file` 严格匹配 `/^[a-z0-9-]{8,48}-r\d+\.webp$/`；
   - 在 `feed(db, origin)` 输出中，若作品存在合法 `data.cover`，透出 `cover: { kind, url: '/media/covers/works/' + file, bg, captured }`；不合法或缺失则输出 `cover: null`；
   - 新增 `clearCover(db, dir, user, id, reason = '')`：
     - 校验权限：必须是 `reviewer(user)`，或者是该作品的 `owner` 且 `kind === 'author'` 且 `verified_until > Date.now()`；否则 `fail(403, ...)`；
     - 原子事务中清除 `works.data.cover` 并写 `history` + `events`（`action = '清除封面'`）；事务提交后安全删除 `join(dir, 'covers', file)`（用 `rmSync(..., { force: true })`，防缺失文件报错）。
2. **新增 API 路由（`live/api.mjs`）**：
   - 注册 `POST /api/works/:id/cover/clear`：复用现有写接口限流与 `requireUser` / CSRF 校验，调用 `clearCover(db, dir, user, id, reason)` 返回 `{ ok: true }`。
3. **新增运维命令（`live/admin.mjs`）**：
   - `set-cover <workId> <kind> <webpPath> [bg]`：校验作品存在、验证 `webpPath` 确为合法 WebP（校验文件头 `RIFF....WEBP` 且体积 `<= 120 KiB`）、原子复制到 `<dataRoot>/covers/<workId>-r<rev>.webp` 并更新 `works.data.cover`；
   - `clear-cover <workId>`：管理员强制清除作品封面并删文件。

### 第二步：安全只读图片路由（`live/server.mjs`）
- 扩展 `/media/covers/` 路由处理：
  - 当路径匹配 `/^\/media\/covers\/works\/([a-z0-9-]{8,48}-r\d+\.webp)$/` 时，从 `join(dir || dataRoot(), 'covers', file)` 读取二进制文件；
  - 拒绝任何包含 `..`、斜杠、空字节或不匹配正则的请求（直接 `404`）；
  - 返回 `Content-Type: image/webp`、`X-Content-Type-Options: nosniff`、`Cross-Origin-Resource-Policy: same-origin`、`Cache-Control: public, max-age=604800, immutable` 及 `ETag`（支持 `304 Not Modified`）。

### 第三步：正式服发现页真实封面与降级 UI（`live/public/discovery.js` + `live/public/main.css`）
- 在 `discovery.js` 中升级 `artwork(site)` 与 `frame(site)`：
  - 若 `site.external && site.cover && site.cover.url?.startsWith('/media/covers/works/')`：
    - `og` / `shot`：渲染 `<span class="art cover-art cover-<kind>">` 内嵌 `<img class="cover-img" src="..." alt="" loading="..." decoding="async">`，`onerror` 时无缝替换回原 CSS 海报与 `poster-copy`；
    - `logo`：渲染纸质品牌居中卡（柔和底色 + 居中 `.cover-logo-badge` + 底部克制域名水印），`onerror` 同样回退原海报；
  - 站内实验作品（`!site.external`）保持原有隔离 `<iframe>` 互动预览不变。
- 在 `live/public/main.css` 中补充 `.cover-art`、`.cover-img`、`.cover-logo-badge` 样式，保持 320px–1707px 零横向溢出与纸质选刊质感。

### 第四步：安全边界与浏览器回归测试（`test/live-boundaries.test.mjs` + `test/live-browser.test.mjs`）
- `test/live-boundaries.test.mjs`：
  - 测试 `/media/covers/works/` 路径穿越攻击（`../webshow.sqlite`、`%2e%2e`、非法后缀 `.js`/`.svg`）全部返回 `404`/`400`；
  - 测试非审核员/非已认领作者调用 `POST /api/works/:id/cover/clear` 返回 `403`；审核员调用成功清除 `works.data.cover` 并删除磁盘 `.webp` 文件；
  - 测试 `webshow-admin set-cover` 拒绝伪造非 WebP 文件与超 120 KiB 文件。
- `test/live-browser.test.mjs`：
  - 为已过审外部作品通过 `set-cover` 绑定测试 WebP 后，打开正式服发现页验证 `#frame img.cover-img` 正常加载（`complete && naturalWidth > 0`），且浏览全程第三方外网请求为 `0`；清除封面后刷新自动无缝回退原海报。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/db.mjs` 升级 `SCHEMA` 版本号（保持 `ADR-05` 双向兼容）。
- 严禁在正式服 Node HTTP 主进程中直接启动 Playwright 浏览器截图（防止低配 ECS OOM，采集一律由离线/受控外部脚本执行后通过 `set-cover` 写入）。
- 严禁放宽 `live/server.mjs` 的 `csp`（保持 `img-src 'self'`）或删改任何既有测试断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 24 --full
```
