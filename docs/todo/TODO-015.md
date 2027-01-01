---
id: 15
slug: dynamic-canonical-share-base
title: 动态规范分享基址适配（消除硬编码 sherlock-miller.github.io 分享链接）
status: READY
min_role: R2
branch: task/todo-015-dynamic-canonical-share-base
allow:
  - showcase/app.js
  - showcase/library/library.js
  - live/public/directory.js
  - test/public-circle.test.mjs
verify:
  - node --test test/public-circle.test.mjs
  - node --test test/showcase.test.mjs
  - node --test test/library.test.mjs
---

# 待办 015：动态规范分享基址适配（消除硬编码 `sherlock-miller.github.io` 分享链接）

## 1. 背景与预期效果
目前 `showcase/app.js`（第 4 行）和 `showcase/library/library.js`（第 25 行）分别硬编码了公开分享基址：
- `const base = 'https://sherlock-miller.github.io/webshow/'`
- `const base = 'https://sherlock-miller.github.io/webshow/library/'`

当阿里云正式备案域名上线后，正式服 `live/` 通过 `/showcase/index.html` 与 `/showcase/library/index.html` 直接复用同一套静态页面。如果继续硬编码 `sherlock-miller.github.io`，用户在正式服点「分享」复制的链接仍会跳回 GitHub Pages，割裂了正式服的评论区与登录态。

本待办按 `ADR-02` 实现安全的动态规范分享基址解析：
- 在**公开静态版（GitHub Pages / 本地文件打开）**中，未注入覆盖值时 100% 保持原 `https://sherlock-miller.github.io/webshow/...` 分享地址；
- 在**正式服（`live/`）**中，由 `live/public/directory.js` 注入同源规范基址，点击选刊、网站库或圈子的「分享」时自动生成正式服当前域名下的规范分享链接。

## 2. 必读上下文文件
- `showcase/app.js`（第 1–10 行 `base` 定义及第 184–192 行 `$('share').onclick`）
- `showcase/library/library.js`（第 20–30 行 `base` 定义及 `shareLink()` 实现）
- `showcase/library/circles.js`（只读确认 `shareCircle` 调用的是 `library.js` 的 `shareLink()`）
- `live/public/directory.js`（16 行正式服桥接脚本）
- `test/public-circle.test.mjs`

## 3. 分步详细实施方案
1. **在正式服桥接脚本中注入同源规范分享基址（`live/public/directory.js`）**：
   - 根据当前 `location.pathname` 注入 `window.webshowShareBase`（只使用 `location.origin` 同源构造，不引入任何外部来源）：
     - 若路径位于 `/showcase/library/` 下（如 `/showcase/library/index.html`），设为 `location.origin + '/showcase/library/'`；
     - 否则设为 `location.origin + '/showcase/'`。
   - 注意脚本加载顺序：`showcase/app.js`、`showcase/library/library.js` 与 `live/public/directory.js` 均使用 `<script defer>`，且 `directory.js` 位于 `<head>` 的 `live-head-slot`（在 `app.js`/`library.js` 之后执行）！因此 `app.js` 与 `library.js` **必须在每次点击分享时动态读取解析函数 `shareBase()`**，绝不能在脚本顶层初始化时一次性固化 `const base = ...`！
2. **在选刊与网站库中实现安全回退的 `shareBase()`（`showcase/app.js` + `showcase/library/library.js`）**：
   - 保留原有常量作为默认回退基址：
     - `showcase/app.js`：`const defaultBase = 'https://sherlock-miller.github.io/webshow/'`
     - `showcase/library/library.js`：`const defaultBase = 'https://sherlock-miller.github.io/webshow/library/'`
   - 编写共享风格的纯校验函数 `shareBase()`：
     ```js
     function shareBase() {
       const custom = window.webshowShareBase
       if (typeof custom === 'string') {
         try {
           const url = new URL(custom)
           if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin === location.origin && !url.search && !url.hash) {
             return url.href
           }
         } catch {}
       }
       return defaultBase
     }
     ```
   - 安全边界：**仅当 `window.webshowShareBase` 与当前页面 `location.origin` 严格同源、协议为 `http:`/`https:` 且不含 `search`/`hash` 时才采纳**；任何跨源、伪造协议（如 `javascript:`）或离线 `file://` 场景一律回退 `defaultBase`。
   - 将 `showcase/app.js` 的 `$('share').onclick` 和 `showcase/library/library.js` 的 `shareLink()` 中使用 `base` 的位置替换为 `shareBase()`。
3. **补充双环境回归测试（`test/public-circle.test.mjs`）**：
   - 验证在公开静态版直接打开 `/showcase/index.html` 与 `/showcase/library/index.html` 时，分享链接仍为 `https://sherlock-miller.github.io/webshow/...`；
   - 验证在正式服通过 `live/public/directory.js`（或模拟注入同源 `window.webshowShareBase`）打开选刊与网站库时，点击「分享」生成的链接以当前正式服 `origin + '/showcase/...'` 开头，且跨源注入值会被拒绝并回退默认地址。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/index.html`、`showcase/library/index.html` 或增删 `showcase/` 文件清单。
- 严禁影响公开静态版（GitHub Pages）默认分享链接行为。
- 严禁引入第三方依赖或发起外部网络请求。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 15
node --test test/public-circle.test.mjs
node --test test/showcase.test.mjs
node --test test/library.test.mjs
```
