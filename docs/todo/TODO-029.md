---
id: 29
slug: live-palette
title: 账号版页面、表单与弹窗配色
status: READY
min_role: R2
branch: task/todo-029-live-palette
allow:
  - live/public/main.css
  - live/public/directory.css
  - test/live-palette.test.mjs
verify:
  - node --test test/live-palette.test.mjs
  - node --test --test-concurrency=2 test/live-browser.test.mjs
---

# 待办 029 · 账号版页面、表单与弹窗配色

## 1. 背景与预期效果

账号版独立加载 main.css，目录桥接页使用 directory.css。两者与公开页共享看板配色值，无需跨分支导入样式。

对应 F1.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- live/public/index.html、live/public/ui.js、live/public/studio.js、live/public/review.js、test/live-browser.test.mjs:42–66。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 main.css:1–10 建立与公开版相同的色彩变量和系统兜底，额外处理 --danger。逐项检查 .top、#feature、#modal、#workspace、表单、通知、审核和管理界面。高亮背景与文字配对，保留海报及作品预览原色。

2. 为导航新增链接及 select[data-appearance] 预留空间。directory.css:1–12 仅处理账号桥接控件及紧凑排列，不重定义公开根变量，评论与分享 hover 保持一致。

3. 基于 live-browser 的本地服务夹具打开 /#discover，在测试页切换根属性，验证白天原值、夜间正文和错误态对比、登录弹窗与卡片色一致、投稿输入保留、窄屏操作与键盘焦点。独立媒体查询夹具验证禁脚本时颜色。

在 `test/live-palette.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 29
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/live-palette.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
