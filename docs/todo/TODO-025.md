---
id: 25
slug: shared-shell
title: 共享首屏脚本与外观状态契约
status: READY
min_role: R1
branch: task/todo-025-shared-shell
allow:
  - showcase/shell.js
  - live/directory.mjs
  - scripts/verify-gate.mjs
  - test/showcase.test.mjs
verify:
  - node --test test/showcase.test.mjs
  - node --test --test-concurrency=2 test/library.test.mjs test/live-browser.test.mjs
---

# 待办 025 · 共享首屏脚本与外观状态契约

## 1. 背景与预期效果

为四个 HTML 入口准备可同步执行的同源脚本。本单只交付公共能力，不开启新首页。

对应 F1.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- live/directory.mjs:10、scripts/verify-gate.mjs:65、scripts/package-live.mjs:16、live/server.mjs:127、test/showcase.test.mjs:21、test/library.test.mjs:21。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 showcase 根清单、directoryFiles 和 test/showcase.test.mjs 的精确清单增加唯一的 shell.js。两个排序清单中插在 prints.js 和 style.css 之间。保持 library 子清单不变。核实打包器和账号服务按 directoryFiles 自动纳入，测试 /showcase/shell.js 状态、类型及正文一致性。

2. 用隔离作用域和 document.currentScript.dataset.entry 识别 public、live、library、community。仅 public 部署目录根和 live 的 / 在无明确目标时用 location.replace 一次进入固定相对地址，见看板。显式 index.html、所有锚点、业务查询和回调原样放行。禁止由输入拼接任意跳转。脚本未接入前用本地多路径 HTML 夹具验证路由矩阵。

3. 按公共约定在首次绘制前求值，监听 matchMedia、storage、pageshow。封装 readPreference、applyAppearance、bindControls，捕获读写异常，存储失败保留当前页选择。DOMContentLoaded 绑定并同步所有 select[data-appearance]，仅用户变更时写入，不重建页面。

4. 在同源双标签测试默认、非法值、两种强制模式、系统变化、恢复跟随、清空存储、禁用存储及重复 pageshow，断言根属性、选中值、meta 与无重复写入。验证拒绝跨域资源。

在 `test/showcase.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 25 --full
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/showcase.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/library.test.mjs test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
