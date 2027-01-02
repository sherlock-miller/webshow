---
id: 32
slug: flow-shell
title: 目录、连续逛外观控件与账号导航桥接
status: PLANNED
min_role: R2
branch: task/todo-032-flow-shell
allow:
  - showcase/library/index.html
  - showcase/library/stream.css
  - live/public/directory.js
  - test/flow-shell.test.mjs
verify:
  - node --test test/flow-shell.test.mjs
  - node --test --test-concurrency=2 test/library.test.mjs test/live-browser.test.mjs
---

# 待办 032 · 目录、连续逛外观控件与账号导航桥接

## 1. 背景与预期效果

在两版共用的流和目录接入真实外观控件，补足账号版常用功能。此单合入后两版根地址才可切换。

对应 F1.4。前置任务为[025](./TODO-025.md)、[026](./TODO-026.md)、[027](./TODO-027.md)、[028](./TODO-028.md)、[030](./TODO-030.md)。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/shell.js、live/server.mjs:95–134、live/public/directory.js:1–46、test/live-browser.test.mjs:354–406。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 library/index.html:20–25 按看板接入 library 入口，在 header 与 #flowBar 各放一个独立标签的下拉框。利用 .flow 显隐，始终只有一个可见。stream.css:22–58 调整短屏、帮助、范围和操作区，保留选刊及列表一键直达。

2. 在 directory.js:14 的站标处理旁仅为账号版 data-account-nav 容器追加同源发现、收藏、投稿与账号入口。发现走 /#discover，收藏与投稿走已有路由，账号操作通过 /#discover 页的 #account 按钮完成，导航文字须说明去向，避免使用未定义的 #account 路由。用 DOM API、安全固定链接，保留原登录、云收藏、评论与插槽逻辑。选刊导航也须有明确发现入口。

3. 分别用公开静态和账号夹具打开 #flow=1，切到第二站，改外观，验证当前站、回看、偏好、退出后列表控件同步、账号导航与可用收藏。断言无跨版账号入口泄漏及短屏溢出。

在 `test/flow-shell.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 32
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/flow-shell.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/library.test.mjs test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
