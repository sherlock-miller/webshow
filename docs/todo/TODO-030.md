---
id: 30
slug: directory-palette
title: 网站库、大学圈与圈子编辑器配色
status: READY
min_role: R2
branch: task/todo-030-directory-palette
allow:
  - showcase/library/library.css
  - showcase/library/circles.css
  - test/directory-palette.test.mjs
verify:
  - node --test test/directory-palette.test.mjs
  - node --test --test-concurrency=2 test/library.test.mjs
---

# 待办 030 · 网站库、大学圈与圈子编辑器配色

## 1. 背景与预期效果

目录和大学圈使用共享纸面配色，并保留学校、选中项和网络标签的辨识度。

对应 F1.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/library/index.html、showcase/style.css:2–9、showcase/library/circles.js、test/library.test.mjs:137–305。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 library.css:1 将 --soft 改为随基础变量变化的次要正文色。检查 #grid、筛选、收藏星、分页、提示和空结果。circles.css:1–16、74–91 检查 #circlesNav.active、#circleTools、#circleEditor、#circleBar 与学校卡片。覆盖 hover、focus-visible、选中、禁用和 placeholder。

2. 仅消费约定变量，禁止依赖未合入的 028 文件。夹具在根元素临时注入约定变量模拟两种配色，不给生产代码写测试开关。

3. 打开列表、#circles、#circle=zju 和编辑器，切换变量前后比对范围、输入、活动项、焦点与对比度。检查长校名、320px 宽及封面无反色。

在 `test/directory-palette.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 30
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/directory-palette.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/library.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
