---
id: 28
slug: paper-palette
title: 公开版基础配色、选刊和朋友页样式
status: READY
min_role: R2
branch: task/todo-028-paper-palette
allow:
  - showcase/style.css
  - showcase/community.css
  - test/paper-palette.test.mjs
verify:
  - node --test test/paper-palette.test.mjs
  - node --test --test-concurrency=2 test/showcase.test.mjs test/public-circle.test.mjs
---

# 待办 028 · 公开版基础配色、选刊和朋友页样式

## 1. 背景与预期效果

公开版三页共用 style.css。本单提供基础变量、选刊和朋友页适配，无需等待脚本。

对应 F1.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/index.html、showcase/community.html:7–18、showcase/library/index.html:21–24、test/showcase.test.mjs:51 起。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 style.css:2–9 保留白天色值，按看板实现根属性及无脚本媒体查询。核对 --rule 同时用作反色底和边框的场景，保证正文、次要文字、标签及按钮可读。

2. 检查 .mast、.options、dialog:200、评论壳及 214–292 的窄屏规则，补齐 select[data-appearance]、键盘焦点和主导航换行。community.css:1–38 覆盖朋友卡、#cards-social 与空态。保持封面、头像和第三方评论内容原色。

3. 用 Playwright 加载真实样式，在夹具设置根属性并切换系统配色，检查显式选择优先、无脚本兜底、弹窗背景、文字对比度及窄屏模拟控件。真实选刊验证选中筛选与卡片不移位。

在 `test/paper-palette.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 28
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/paper-palette.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/showcase.test.mjs test/public-circle.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
