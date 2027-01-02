---
id: 31
slug: community-appearance
title: 朋友页接入外观与首页入口
status: PLANNED
min_role: R2
branch: task/todo-031-community-appearance
allow:
  - showcase/community.html
  - showcase/community.css
  - test/community-appearance.test.mjs
verify:
  - node --test test/community-appearance.test.mjs
  - node --test --test-concurrency=2 test/public-circle.test.mjs
---

# 待办 031 · 朋友页接入外观与首页入口

## 1. 背景与预期效果

让独立朋友页可以返回首页或明确进入选刊，跟随同源偏好。嵌入评论保留当前通信和来源限制。

对应 F1.4。前置任务为[025](./TODO-025.md)、[028](./TODO-028.md)。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/shell.js、showcase/community.js:6–15、171、257–264、test/public-circle.test.mjs:71–179。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 community.html:9–18 按看板接入 community 入口。在顶层导航添加连续逛与外观选择，原选刊链接改到 index.html，站标回 ./。保留学校及朋友链接。检查嵌入时原有隐藏导航条件，禁止在嵌入区额外展示工具栏。

2. 在 community.css:38 调整窄屏排列，不影响 #cards-social 滚动。禁止更改第三方主题参数、来源校验、CSP 或社区网络行为。

3. 以本地拦截复用 public-circle 夹具，验证独立页三档、选择记忆、站标和选刊目标，嵌入时无重复导航，原有受信和非受信父页面用例继续通过。

在 `test/community-appearance.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 31
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/community-appearance.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/public-circle.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
