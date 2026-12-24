# 参与 Webshow

先读[产品方向与路线图](docs/product-roadmap.md)，再从 [GitHub Issues](https://github.com/sherlock-miller/webshow/issues) 选一个问题。推荐作品可写明具体原站 URL、作者、适用设备、用户可以完成的任务和预期结果。认领开发任务时，可以在对应 Issue 说明计划解决的场景和验证方式，方便其他人接续。

改动发现卡片时，检查读者还能一眼看到原站是谁、进去能做什么、怎样打开它。改动收录或巡检时，用同一条记录验证发现页和搜索结果的可分发状态，复审时记录检查的是哪个版本。新增样例时，覆盖不同形式的网页，并写下核心任务、成功结果和适用设备。这些规则帮助大家在独立实现功能时保持同一个产品方向。

## 本地开发

按 [README 的启动步骤](README.md#启动)安装 Node.js 24 或更新版本、项目依赖和 Playwright Chromium。启动后，`127.0.0.1:4173` 是发现页和巡检台，`127.0.0.1:4174` 模拟作者原站。审查状态存于 `.webshow/audit.sqlite`，收藏保存在浏览器本地。

| 想改哪里 | 入口 |
| --- | --- |
| 示例条目和原站页面 | [catalog.mjs](catalog.mjs) 和 [sites.mjs](sites.mjs) |
| 发现、搜索、筛选、收藏、巡检台 | [public/index.html](public/index.html)、[public/app.js](public/app.js) 和 [public/style.css](public/style.css) |
| 巡检断言、状态更新、API 和两个本地服务 | [server.mjs](server.mjs) |
| 原站跳转和暂停恢复回归 | [test/lifecycle.test.mjs](test/lifecycle.test.mjs) |

巡检为每个示例执行约定的浏览器操作。新站点等待首检，通过后进入推荐，失败后暂停分发。暂停的站点复检通过时进入待恢复，恢复前会核对当前版本。发现和搜索共同使用 `/api/feed` 返回的可分发条目。

## 提交前验证

1. 运行 `npm test`。回归使用独立临时数据库和端口。若使用已安装的 Chrome，在运行前设置 `WEBSHOW_BROWSER_CHANNEL=chrome`。Windows PowerShell 可用 `$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'`。
2. 巡检改动按 [README 的体验流程](README.md#体验流程)复现一次故障到恢复，检查搜索和发现页同步变化。发现页改动可补测窄屏和触屏，记录所用设备或仿真条件。
3. 提交 Pull Request 时关联 Issue，写明影响到的用户操作、复现步骤和验证结果。涉及当前功能范围或产品方向的变化时，同步更新路线图。

公开议题、文档和测试使用可公开的内容及合成样本。私聊、凭据、未公开的授权记录和本机审查数据库留在各自受控的位置。
