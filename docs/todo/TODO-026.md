---
id: 26
slug: flow-return-scope
title: 连续逛范围、回看与列表返回
status: READY
min_role: R2
branch: task/todo-026-flow-return-scope
allow:
  - showcase/library/stream.js
  - showcase/library/library.js
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs
---

# 待办 026 · 连续逛范围、回看与列表返回

## 1. 背景与预期效果

让首页可直接复用 #flow=1，区分自由浏览、指定站点和列表内浏览，避免一次换站生成一条浏览器历史。

对应 F3.4。前置任务为无。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- showcase/library/index.html:79–115、circles.js 的 params/restore（位于 showcase/library）、test/library.test.mjs:584–938。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 在 library.js:299–343 的 updateAddress、restore、filter 保留首屏种子快路径。以圈子参数、q、source、lang、net、topic、fav 归一化成范围标识，排除站名和页码。显式 site 优先。失效链接提示原因，空范围显示恢复筛选及选刊、列表入口，不跨范围补站。

2. 在 stream.js:108、295–347 的 keepTab、enter、leave 中按范围隔离 trail，最多保存 24 条回看，过滤过期、屏蔽及越界站。旧记录安全降级，存储不可用仍可切卡。刷新和 pageshow 不重复抽取，不等待整库才显示普通首卡。

3. 在 enterFlow.onclick:363 保存列表页码、定位站及滚动位置，进入时仅 push 一次，paint 换站 replace，保留必要的 history.state。退出时先关帮助或弹窗，再恢复来源列表与焦点。直接进入则退出到可刷新列表，前进后退无循环。

4. 覆盖两种范围互切、无效站、空结果、从第 2 页进入再退出、第二站刷新与回看、禁存储、连续 25 次换站、过期清理和返回键。保留触屏长文防误触测试。

在 `test/library.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 26
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/library.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
