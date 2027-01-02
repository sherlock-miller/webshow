---
id: 33
slug: public-flow-home
title: 公开版首页切换与选刊直达兼容
status: PLANNED
min_role: R1
branch: task/todo-033-public-flow-home
allow:
  - showcase/index.html
  - showcase/app.js
  - test/public-circle.test.mjs
  - test/showcase.test.mjs
verify:
  - node --test test/showcase.test.mjs
  - node --test --test-concurrency=2 test/public-circle.test.mjs test/library.test.mjs test/live-browser.test.mjs
---

# 待办 033 · 公开版首页切换与选刊直达兼容

## 1. 背景与预期效果

将 Pages 部署根目录切到连续逛，明确保留选刊地址与历史分享链接。账号服务复用同一 HTML，不能把账号选刊误判为首页。

对应 F3.4。前置任务为[032](./TODO-032.md)。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/shell.js、showcase/index.html:20–45、showcase/app.js:43、131–132、158–162、192–208，test/public-circle.test.mjs:105、140、165、235。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 index.html 样式前接入 public 入口，导航增加连续逛与外观控件。站标和首页链接用部署相对路径，兼容子目录和 file 预览。保留 .stream-link 的筛选范围和 .browse-link 的列表语义，禁止重复同名控件造成歧义。

2. 检查 address、openShared 与 requested。清空筛选后仍保持显式选刊地址，必要时用 index.html 保留选刊上下文。不要改变 #index 的锚点滚动、作品和期号解析及已有分享基址。防止根锚点清空后点站标只触发同文档导航，必要时为站标绑定相同目标，连续逛可直接链接 library/index.html#flow=1。

3. 在 public-circle.test 中将原来检验选刊的空路径导航显式指向 index.html，保留路径分支、原断言、跨源与分享期望。新增真实根地址、子路径、裸根带作品锚点、期号、清筛刷新、#join、选刊回首页、外观记忆及无外联用例。确认首页直出流，无选刊闪现。

在 `test/showcase.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 33 --full
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/showcase.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/public-circle.test.mjs test/library.test.mjs test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
