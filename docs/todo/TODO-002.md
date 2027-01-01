---
id: 2
slug: explicit-html-slots
title: 建立显式 HTML 插槽契约，消除 live/server.mjs 正则替换耦合
status: READY
min_role: R1
branch: task/todo-002-explicit-html-slots
allow:
  - live/server.mjs
  - live/public/directory.js
  - showcase/index.html
  - showcase/library/index.html
  - test/live-browser.test.mjs
verify:
  - npm run test:live
  - node --test test/showcase.test.mjs test/library.test.mjs
---

# 待办 002：建立显式 HTML 插槽契约，消除 `live/server.mjs` 正则替换耦合

## 1. 背景与预期效果
当前 `live/server.mjs` 的 `staticFiles()`（约第 60–67 行）在读取 `../showcase/*.html` 时，使用了脆弱的正则与字符串替换来移除公开版「朋友」链接、`comments.js` 并注入账号版的 `/directory.css` 与 `/directory.js`。一旦后续前端待办微调了 `showcase/index.html` 的导航属性顺序或文案，正式服的静态目录集成就会静默损坏。

本待办（`R1` 级跨端契约重构）将其升级为**显式结构化锚点替换 + 启动期强校验断言**，彻底消除静默失效风险。

## 2. 必读上下文文件
- `live/server.mjs`（重点看第 50–75 行 `staticFiles()`）
- `showcase/index.html`
- `showcase/library/index.html`
- `live/public/directory.js`
- `test/showcase.test.mjs`、`test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **在 `showcase/index.html` 与 `showcase/library/index.html` 中标注显式同源插槽注释（零运行时开销、零 CSP 影响）**：
   - 将仅在公开静态版展示的「朋友」导航项包裹在稳定成对注释标记内，例如：
     `<!--webshow:public-friends-start--><a class="friends-link" href="...">朋友</a><!--webshow:public-friends-end-->`
   - 将公开静态版专用的 `comments.js` 脚本标签包裹在：
     `<!--webshow:public-comments-start--><script defer src="..."></script><!--webshow:public-comments-end-->`
   - 将页脚中的版次提示词包裹在：
     `<!--webshow:edition-label-start-->公开静态版。<!--webshow:edition-label-end-->`
   - 在 `</head>` 前放置明确挂载锚点 `<!--webshow:live-head-slot-->`。
2. **在 `live/server.mjs` 中实现强校验转换函数 `adaptShowcaseHTML(file, html)`**：
   - 对 `directoryFiles` 中的每个 `.html` 文件，检查必需锚点是否存在；**若任一必需锚点缺失，立即在服务启动阶段 `throw new Error('Showcase HTML slot contract broken in ' + file)`**，绝不允许静默漏替换！
   - 使用精确锚点区间替换为账号版所需的 `<link rel="stylesheet" href="/directory.css"><script defer src="/directory.js"></script>` 与 `账号版选刊。` 文案，并彻底确保转换后的账号版 HTML 中不再残留 `comments.js` 或公开版 `community.html` 入口。
3. **补充回归测试**：
   - 在 `test/live-browser.test.mjs` 中验证账号版访问 `/showcase/index.html` 与 `/showcase/library/index.html` 时样式、站内评论弹窗与导航正常，且若传入破坏插槽的 HTML 会显式抛错（或验证转换产物包含 `/directory.js` 且不含 `comments.js`）。
   - 确保公开版 `test/showcase.test.mjs` 与 `test/library.test.mjs` 100% 原样通过。

## 4. 严禁触碰的边界与红线
- 严禁在 `showcase/` 或 `showcase/library/` 下新增任何额外文件（保持四方文件清单不变）。
- 严禁改变 `showcase/*.html` 的 `<meta http-equiv="Content-Security-Policy" ...>` 或引入任何内联脚本。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 2 --full
```
