---
id: 14
slug: live-unified-saves-ui
title: 正式服前端跨视图统一收藏夹与一键导入合并本机游客收藏 UI
status: READY
min_role: R1
branch: task/todo-014-live-unified-saves-ui
allow:
  - live/server.mjs
  - live/public/directory.js
  - live/public/discovery.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 014：正式服前端跨视图统一收藏夹与一键导入合并本机游客收藏 UI

## R1 接手范围（2027-01-02 主理人授权）

账号版目录继承的公开页 meta CSP 以 default-src 'none' 拦截同源会话和收藏请求。仅允许 R1 在 live/server.mjs 的 adaptShowcaseHTML 中为账号版副本补充 connect-src 'self'，保留其余指令、HTTP 安全响应头与公开版原文。对两份模板增加策略隔离与异常契约测试，复查第三方请求、收藏持久化和本机导入。

## 1. 背景与预期效果
> **前置依赖**：待办 13（后端 `dir-*` 云收藏与 `/api/saves/import`）、待办 15（动态规范基址，共用 `live/public/directory.js`）与待办 18（共用 `live/public/main.css` 与 `test/live-browser.test.mjs`）均合入 `main` 后，由 `R1` 将本单状态翻转为 `READY`。

目前在正式服（`live/`）中，用户点进 `/showcase/`（选刊）或 `/showcase/library/`（网站库）时，点击「收藏」仍只写入当前浏览器 `localStorage`，不会同步到账号云收藏；同时账号版「收藏」页也看不到目录收藏，且没有把游客阶段本机收藏一键同步上云的入口。

本待办完成前端统一体验：
1. 登录用户在正式服的 `/showcase/` 与 `/showcase/library/` 页面点击收藏时，直接通过同源 `/api/directory` 与 `/api/works/:id/save` 同步至账号云端收藏（未登录时仍沿用本机浏览器收藏）；
2. 在正式服「收藏」视图（`#saved`）中统一展示正式作品收藏与来自目录/选刊的云收藏（支持取消收藏、直达原站与导出书签 HTML/JSON）；
3. 当检测到本机 `localStorage` 中存在游客收藏（发现页 `webshow/live/saves`、选刊 `webshow-editorial-saves-v1` 或网站库 `webshow-library-saves-v1`）且用户已登录时，在「收藏」页顶栏展示克制的「导入本机收藏」按钮，一键调用 `POST /api/saves/import` 合并上云。

## 2. 必读上下文文件
- `live/public/directory.js`（查看正式服注入到 `/showcase/*` 页面的同源桥接逻辑）
- `live/public/discovery.js`（查看 `#saved` 收藏视图渲染、导出按钮与 `state.saves` / `state.savedDirectory` 使用方式）
- `live/public/ui.js`（只读了解 `request()`、`state`、`button()`、`toast()` 等工具函数）
- `live/public/main.css`
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **在 `/showcase/*` 桥接脚本中接入登录态云收藏（`live/public/directory.js`）**：
   - 加载时发起一次轻量的同源 `GET /api/session`（捕获失败静默降级，不影响游客浏览）；
   - 若已登录（存在 `session.user` 与 `csrf`），接管选刊 `#save` 或网站库 `#bookmark` 按钮的收藏同步：
     - 根据当前原站链接（`#open, #visit` 的 `href`）与 `session.savedDirectory` / `session.saves` 同步按钮状态；
     - 点击收藏/取消收藏时先通过 `/api/directory?site=<encodedUrl>` 解析目标 ID，再携带 `X-Webshow: 1` 与 `X-Webshow-Csrf` 调用 `POST /api/works/<id>/save`，成功后同步更新按钮文本与 `aria-pressed`；
   - 未登录时完全保持既有 `localStorage` 逻辑零改动。
2. **在正式服「收藏」页统一展示目录云收藏与本机导入入口（`live/public/discovery.js` + `live/public/main.css`）**：
   - 当 `savedOnly`（`#saved`）激活且 `state.user` 已登录时：
     - 若 `state.savedDirectory?.length` 非空，在收藏列表下方（或统一卡片区）以纸质选刊一致的轻量卡片样式呈现来自网站库/选刊的云收藏条目（包含站名、域名、直达原站链接、进入评论区链接及「取消收藏」按钮），并同步纳入「导出书签 HTML」与「导出 JSON」数据集合；
     - 扫描本机 `localStorage` 中的游客收藏 URL（发现页已收藏且可映射 URL 的在架站点 + 选刊/网站库本地键中可解析的 URL，若有未在云端收藏的条目），显示「导入本机收藏」按钮；点击后调用 `request('/api/saves/import', { urls })`，完成后 `toast('已同步 N 个本机收藏')` 并刷新页面状态。
   - 所有动态文本严格使用 `textContent` / `el()`，禁止任何 `innerHTML`；320px–1707px 视口无横向溢出。
3. **补充端到端浏览器回归测试（`test/live-browser.test.mjs`）**：
   - 测试登录用户在正式服 `/showcase/library/index.html` 收藏一个目录站点后，返回 `/#saved` 可直接看到该目录云收藏并可取消收藏；
   - 测试游客在本机收藏后登录，点击「导入本机收藏」成功合并至云端收藏且刷新后仍保留。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/` 下的任何公开静态版文件（仅通过 `live/public/directory.js` 在正式服桥接）。
- 严禁删除或放宽 `test/live-browser.test.mjs` 中的既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 14 --full
node --test test/live-browser.test.mjs
```
