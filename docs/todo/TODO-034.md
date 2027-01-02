---
id: 34
slug: live-flow-home
title: 账号版首页切换、发现入口与发布冒烟
status: PLANNED
min_role: R1
branch: task/todo-034-live-flow-home
allow:
  - live/public/index.html
  - live/public/app.js
  - scripts/smoke-live.mjs
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
  - node --test --test-concurrency=2 test/live-boundaries.test.mjs test/live-circle.test.mjs
---

# 待办 034 · 账号版首页切换、发现入口与发布冒烟

## 1. 背景与预期效果

账号版游客与会员打开根地址直接逛，保留发现、作品、登录回调、工作台和发布巡检。

对应 F3.4。前置任务为[029](./TODO-029.md)、[032](./TODO-032.md)。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/shell.js、live/public/discovery.js:177、700–730、live/public/directory.js、test/live-helper.mjs、scripts/smoke-live.mjs:40–49。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 index.html:6–25 将 live 入口置于样式及模块前，兼容浅深色 meta。导航增加连续逛与外观控件。站标和连续逛从任一 hash 都能到流，注意同文档清 hash 不重新执行 head。保持发现为 #discover，保留原账号按钮与权限显隐。

2. 检查 app.js:11–46 及 hashchange、pageshow，明确回调与 ?work 优先，已有栏目不得被默认路由抢走。处理同文档回首页，禁止重复跳转和以会话请求阻塞第一站。账号入口由 /#discover 到可见 #account。保留所有授权检查。

3. 在 live-browser.test.mjs:21 将发现夹具 opened 指向 /#discover。第 64 行点站标后先断言连续逛，再经发现入口继续原 #name 断言。保留主题对比、权限、回调、投稿、收藏、评论和作品测试。新增根首页游客及登录态、慢会话、返回、无外联与夜间弹窗用例。

4. 在 smoke-live.mjs:40–49 保留根响应 200 和 CSP 检查（可用 request 单独请求根文档，避免导航被 replace 中断），增加首卡与换站检查，再去 /#discover 检查 #name，保留全部实验交互。用本地 fixture 启动服务，在新增测试里异步运行 smoke-live 指向该回环地址，检查退出码和结果，禁止访问生产。

在 `test/live-browser.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 34 --full
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/live-boundaries.test.mjs test/live-circle.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
