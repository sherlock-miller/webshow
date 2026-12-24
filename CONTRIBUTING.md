# 参与 Webshow

先读[产品方向与路线图](docs/product-roadmap.md)，再从 [GitHub Issues](https://github.com/sherlock-miller/webshow/issues) 选一个问题。推荐作品可写明具体原站 URL、作者、适用设备、用户可以完成的任务和预期结果。认领开发任务时，可以在对应 Issue 说明计划解决的场景和验证方式，方便其他人接续。

改动发现卡片时，检查读者还能一眼看到原站是谁、进去能做什么、怎样打开它。改动收录或巡检时，用同一条记录验证发现页和搜索结果的可分发状态，复审时记录检查的是哪个版本。新增样例时，覆盖不同形式的网页，并写下核心任务、成功结果和适用设备。这些规则帮助大家在独立实现功能时保持同一个产品方向。

## 本地开发

按 [README 的启动步骤](README.md#启动)安装 Node.js 24 或更新版本、项目依赖和 Playwright Chromium。启动后，`127.0.0.1:4173` 是发现页和巡检台，`127.0.0.1:4174` 模拟作者原站。审查状态存于 `.webshow/audit.sqlite`，收藏保存在浏览器本地。

| 想改哪里 | 入口 |
| --- | --- |
| 示例条目和原站页面 | [catalog.mjs](catalog.mjs)、[sites.mjs](sites.mjs) 和 [sampling.mjs](sampling.mjs) |
| 发现、搜索、筛选、收藏、巡检台 | [public/index.html](public/index.html)、[public/app.js](public/app.js) 和 [public/style.css](public/style.css) |
| 巡检断言、状态更新、API 和两个本地服务 | [server.mjs](server.mjs) 和 [inspection.mjs](inspection.mjs) |
| 投稿、作者演示、人工复核 | [规则说明](docs/submissions.md)、[public/studio.js](public/studio.js)、[public/studio.css](public/studio.css) |
| 两版共用的投稿选项、规则与 SQLite 存储 | [public/choices.js](public/choices.js)、[submissions.mjs](submissions.mjs)、[submission-store.mjs](submission-store.mjs) |
| 单文件构建与离线运行 | [scripts/export-html.mjs](scripts/export-html.mjs)、[scripts/offline.mjs](scripts/offline.mjs) |
| 投稿接口与两版页面回归 | [test/submissions.test.mjs](test/submissions.test.mjs)、[test/studio.test.mjs](test/studio.test.mjs) |
| 启动临时服务、原站跳转和轨道实验室回归 | [test/server.mjs](test/server.mjs) 和 [test/lifecycle.test.mjs](test/lifecycle.test.mjs) |
| 画幅换算器故障和跨版本恢复 | [test/inspection.mjs](test/inspection.mjs) |
| 触摸手势、筛选、收藏和返回位置 | [test/discovery.mjs](test/discovery.mjs) |

巡检为每个示例执行约定的浏览器操作。新站点等待首检，通过后进入推荐，失败后暂停分发。暂停的站点复检通过时进入待恢复，恢复前会核对当前版本。发现和搜索共同使用 `/api/feed` 返回的可分发条目。

服务版每轮最多并行检查三个本地示例。连接失败、超时或 HTTP 408、429、500、502、503、504 会等待 200 毫秒后重试一次。页面已加载但核心操作失败时直接记录原因。断连演示只拦截巡检浏览器对示例的一次请求。离线版在页面内模拟首次 503，随后在隔离的预览里实际操作作品。

前台页面每 2.5 秒校验所需数据，后台页面在切回时刷新。发现、投稿和巡检接口使用 ETag 校验内容，未变化时返回 HTTP 304。发布、审核、修订或撤回后要确保列表和时间线都能及时更新。

### 用画幅换算器读懂一次更新

1. `catalog.mjs` 提供推荐卡片和巡检任务。`sites.mjs` 在 4174 端口的 `/aspect` 页面中根据 `broken` 决定是否更新换算结果。发布故障或修复时，服务端递增 `revision`。
2. `/api/feed` 里，`previewVersion` 代表原站当前版本，`version` 代表巡检通过的版本。发布后到巡检前，这两个值可以不同。发现页只在切换作品或原站版本变化时重建预览，平常轮询不会打断操作。
3. 巡检在浏览器中输入 1200，再点 4:3，检查是否出现 `1200 × 900 px`。巡检途中版本变化会丢弃本轮结果。站点状态和审核记录写入同一个 SQLite 事务。
4. 恢复时，前端通过 `POST /api/audit/aspect/restore?revision=5` 提交页面显示的版本。只有站点处于待恢复，且提交版本、已检版本和原站版本都相同，才能恢复推荐。版本缺失或不匹配会返回 HTTP 409。

## 提交前验证

1. 运行 `npm run build` 和 `npm test`。请把更新后的 `Webshow.html` 和源码一起提交。回归会比对构建结果，在断网的浏览器里打开单文件，并在独立临时数据库和端口上运行服务版。若使用已安装的 Chrome，在运行前设置 `WEBSHOW_BROWSER_CHANNEL=chrome`。Windows PowerShell 可用 `$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'`。
2. 巡检改动按 [README 的体验流程](README.md#体验流程)复现一次故障到恢复，检查搜索和发现页同步变化。发现页改动可补测窄屏和触屏，记录所用设备或仿真条件。
3. 提交 Pull Request 时关联 Issue，写明影响到的用户操作、复现步骤和验证结果。涉及当前功能范围或产品方向的变化时，同步更新路线图。

公开议题、文档和测试使用可公开的内容及合成样本。私聊、凭据、未公开的授权记录和本机审查数据库留在各自受控的位置。
