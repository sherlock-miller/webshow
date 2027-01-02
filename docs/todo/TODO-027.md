---
id: 27
slug: flow-primary-nav
title: 连续逛首屏导航与触屏布局
status: READY
min_role: R2
branch: task/todo-027-flow-primary-nav
allow:
  - showcase/library/index.html
  - showcase/library/stream.css
  - test/flow-primary-nav.test.mjs
verify:
  - node --test test/flow-primary-nav.test.mjs
  - node --test --test-concurrency=2 test/library.test.mjs
---

# 待办 027 · 连续逛首屏导航与触屏布局

## 1. 背景与预期效果

在独立 #flow=1 页面先完成可用的首页工具栏，根入口由后续任务切换。

对应 F3.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/library/stream.js:33–79、257–290，showcase/library/library.js:299–343，showcase/style.css:214–292，test/library.test.mjs:729 起。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 调整 index.html:40–49、83–110。列表导航增加连续逛，站标回到部署根。#flowBar 内保留 #exitFlow、#scope、#tune，追加可见的连续逛当前项、指向 ../index.html 的选刊链接，网站库由退出按钮一步到达。预留 data-account-nav 容器给账号桥接，保留所有 HTML 插槽。外观控件由 032 加入。

2. 在 stream.css:22–58、75–119 按实际高度安排工具栏和正文。为后续外观下拉预留空间。支持两行布局及安全区，禁止隐藏核心入口、遮挡上一站或下一站。保留长文内部滚动、帮助面板与焦点可见。使用公共色彩变量，替换流内硬编码浅色表面。

3. 新增独立测试直达 #flow=1，验证主操作及选刊可见、退出显示列表、导航返回、帮助不挡操作和五档宽度无溢出。模拟额外下拉及账号链接检查窄屏，保持原有按键与触屏行为。

在 `test/flow-primary-nav.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 27
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/flow-primary-nav.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/library.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
