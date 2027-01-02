---
id: 35
slug: home-appearance-e2e
title: 双版首页与外观联合验收
status: PLANNED
min_role: R2
branch: task/todo-035-home-appearance-e2e
allow:
  - test/home-appearance-e2e.test.mjs
verify:
  - node --test test/home-appearance-e2e.test.mjs
  - node --test --test-concurrency=2 test/showcase.test.mjs test/library.test.mjs test/public-circle.test.mjs test/live-browser.test.mjs
---

# 待办 035 · 双版首页与外观联合验收

## 1. 背景与预期效果

为 F3.4 与 F1.4 留下真实入口的联合回归。仅新增测试，故障按所属单报告，不代改业务。

对应 F3.4。前置任务为[031](./TODO-031.md)、[033](./TODO-033.md)、[034](./TODO-034.md)。以看板和文件头同时为 READY 为开工条件。基于最新 main 在独立 Worktree 施工。

## 2. 必读上下文

- [产品说明书第四章](../blueprint/01-product-strategy.md)、[路线图 ADR-07、ADR-08 与 5.1](../blueprint/02-architecture-and-roadmap.md)、[本批公共约定](./INDEX.md#home-batch)。
- test/live-helper.mjs、test/showcase.test.mjs:481–543、test/library.test.mjs:729–938、test/public-circle.test.mjs:35–63、test/live-browser.test.mjs:21–66。
- 阅读 allow 中已有文件。行号以 aee4c02 为基准，前置任务合入后按函数或选择器重新定位。

## 3. 分步实施与验收

1. 启动带部署子路径的本机静态服务和 fixture 账号服务。分别用独立浏览器上下文验证根首页、选刊、网站库、圈子、朋友、发现及受限路由。监控导航链、页面异常和第三方请求。外站往返用受控拦截模拟，不访问真实站点。

2. 逐版覆盖首卡、上滑、方向键、长文滚动、第二站切换外观、原站返回、刷新回看、退出到列表、限定范围与登录前后收藏。检验更改主题不会重置表单、滚动或浏览历史。

3. 模拟系统亮暗变化、手动覆盖、切回跟随、同源双标签、跨域隔离、拒绝存储、非法值。记录首个可见帧根属性和背景，验证没有错误主题或中间栏目闪现。覆盖看板五档宽度、两种实际配色、焦点、控件可点击与正文对比度。

4. 以同一单调时钟从根导航前计到可成功换站，含中间跳转。记录浏览器、设备、缓存、样本与各次耗时。用浏览器性能跟踪记录首屏最大主线程任务，不能仅依赖 50ms 起报的 longtask。按路线图 <1s、<30ms 分别报告，超标或无法采样须标注未通过并交 R1 复核，避免把整机争用当作功能错误。

在 `test/home-appearance-e2e.test.mjs` 中追加上述验收断言。新增浏览器用例沿用现有 Playwright、WEBSHOW_BROWSER_CHANNEL 与本地夹具，关闭浏览器及临时服务，捕获页面异常和意外外联。不得依赖尚未合入的兄弟任务。

## 4. 边界

仅修改 allow 中的文件，不动待办、历史 Demo、依赖或无关样式。保留既有测试与断言强度，禁用跳过、放宽超时和针对测试环境的业务分支。保持 CSP 和静态资源契约，首屏与换站零第三方请求。出现白名单阻塞或连续三次修复未通过时按宪章熔断。

## 5. 自检

```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 35
if ($LASTEXITCODE) { throw "验证失败" }
node --test test/home-appearance-e2e.test.mjs
if ($LASTEXITCODE) { throw "验证失败" }
node --test --test-concurrency=2 test/showcase.test.mjs test/library.test.mjs test/public-circle.test.mjs test/live-browser.test.mjs
if ($LASTEXITCODE) { throw "专项测试失败" }
```

提交到指定分支，交付时附变更清单、提交号、测试计数和待审风险。合并由 R1 另行验收。
