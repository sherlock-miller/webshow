# WebShow 待办任务总看板与功能拆单追踪表 (Todo Master Index)

> **权限与协同流转铁律**：
> 1. **`R2`（专项研发执行权限）**：对 `docs/todo/**` **严格只读**。仅可认领状态为 **`READY`** 且最低权限为 **`R2`** 的待办（所有同时处于 `READY` 状态的 `R2` 待办已由 `R0/R1` 确保修改文件白名单 **100% 零交集**，多开并发绝不冲突！）。
> 2. **`R1`（主审合并与方案拆解权限）**：
>    - **编写新功能待办实施方案**：参照 [`docs/blueprint/01-product-strategy.md`](../blueprint/01-product-strategy.md)（产品说明书）与 [`docs/blueprint/02-architecture-and-roadmap.md`](../blueprint/02-architecture-and-roadmap.md) 第四章的 **35 项功能清单（`F1.1`~`F11.5`）**，按第五章“五条拆单铁律”将下方【待 `R1` 拆解功能池】中的模块编写为新的 `TODO-036.md`、`TODO-037.md`...；
>    - **验收合并与状态流转**：验收合入某待办分支进 `main` 后，将其状态改为 `DONE`，并将依赖它的下游 `PLANNED` 待办翻转为 `READY`；
>    - **核心攻坚**：执行状态为 `READY` 且最低权限为 `R1` 的核心底座待办。
> 3. **`R0`（总架构与规划权限）**：统筹跨阶段产品方向、架构演进与疑难阻塞仲裁。

---

## 一、 已编拟实施方案的编号待办队列（`TODO-001` ~ `TODO-035`）

- 状态说明：**`READY`** = 当前立即可认领执行（同批 `R2` 的 `READY` 项文件白名单完全互斥）；**`PLANNED`** = 方案已就绪，待前置依赖合入 `main` 后由 `R1` 翻转为 `READY`；**`DONE`** = 已验收合入 `main`。

| 待办编号 | 当前状态 | 最低权限 | 归属功能号 | 任务标题与实施方案链接 | 允许修改文件白名单（`allow`） | 前置依赖 |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| **待办 1** | **`DONE`** | **`R1`** | `F1.1` | [`TODO-001` · 审查并合入性能优化分支 `optimize/2027-01-review`](./TODO-001.md)（合入 `04dd985`） | `showcase/comments.js`, `community.js`, `library/circles.js`, `library/library.js`, `test/public-circle.test.mjs`, `docs/progress.md` | 无 |
| **待办 2** | **`DONE`** | **`R1`** | `F1.2` | [`TODO-002` · 建立显式 HTML 插槽契约，消除 `live/server.mjs` 正则替换耦合](./TODO-002.md)（合入 `31bb3d6`） | `live/server.mjs`, `live/public/directory.js`, `showcase/index.html`, `showcase/library/index.html`, `test/live-browser.test.mjs` | 待办 1 已合入 |
| **待办 3** | **`DONE`** | **`R2`** | `F5.1` | [`TODO-003` · 大学圈第二批高校个人站线索核验与扩充（新增 6 所高校）](./TODO-003.md)（合入 `b606e3f`） | `showcase/library/campuses.js`, `showcase/library/circles.js`, `docs/circles.md` | **无（立即可并行）** |
| **待办 4** | **`DONE`** | **`R2`** | `F3.1` | [`TODO-004` · 连续逛（Flow Mode）移动端原站往返状态恢复与触屏防误触加固](./TODO-004.md)（合入 `5b39a0b`） | `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | 无 |
| **待办 5** | **`DONE`** | **`R2`** | `F2.1` | [`TODO-005` · 第二期主题选刊《课本上没法拖动的那张图》6 件交互作品与矢量题图](./TODO-005.md)（合入 `f0cf2f0`） | `showcase/picks.js`, `showcase/prints.js`, `docs/field-notes.md` | **无（立即可并行）** |
| **待办 6** | **`DONE`** | **`R2`** | `F5.2` | [`TODO-006` · 离线高校友链图谱半自动线索挖掘脚本（`discover_campuses.py`）](./TODO-006.md)（合入 `941b175`） | `scripts/library/discover_campuses.py`, `scripts/library/test_library.py` | **无（立即可并行）** |
| **待办 7** | **`DONE`** | **`R1`** | `F3.2` | [`TODO-007` · 网站库「首屏种子优先起播 + 后台空闲渐进水合」秒开改造](./TODO-007.md)（合入 `8d0b42d`） | `showcase/library/library.js`, `showcase/library/stream.js`, `scripts/library/export_sites.py`, `test/library.test.mjs` | 待办 1、4 已合入 |
| **待办 8** | **`DONE`** | **`R2`** | `F6.1` | [`TODO-008` · 账号版「30 秒一步链接快投（读者代荐极简模式）」交互升级](./TODO-008.md)（合入 `614d7cd`） | `live/public/studio.js`, `live/public/main.css`, `test/live-browser.test.mjs` | 无 |
| **待办 9** | **`DONE`** | **`R1`** | `F6.2` | [`TODO-009` · 根域名 `.well-known/webshow.txt` 作者认领双通道与防越权校验](./TODO-009.md)（合入 `417bb7f`） | `live/probe.mjs`, `live/checks.mjs`, `live/public/community.js`, `test/live-boundaries.test.mjs`, `docs/live-guide.md` | 待办 8 已合入，可由 R1 执行 |
| **待办 10** | **`DONE`** | **`R2`** | `F2.3` | [`TODO-010` · `live` 审核库到 `showcase` 公开选刊的只读脱敏导出工具](./TODO-010.md)（合入 `cf12fb4`） | `scripts/export-showcase-picks.mjs`, `test/export-showcase.test.mjs` | **无（立即可并行）** |
| **待办 11** | **`DONE`** | **`R2`** | `F8.1` | [`TODO-011` · 外站版本变更差异对比与复审简报生成器（`review-diff-brief.mjs`）](./TODO-011.md)（合入 `5209b4e`） | `scripts/review-diff-brief.mjs`, `test/review-diff-brief.test.mjs` | **无（立即可并行）** |
| **待办 12** | **`DONE`** | **`R2`** | `F4.1` | [`TODO-012` · 收藏夹跨格式零锁定导出（标准浏览器书签 HTML + JSON）](./TODO-012.md)（合入 `d31680f`） | `showcase/library/library.js`, `live/public/discovery.js`, `test/library.test.mjs` | 待办 1、4、7 已合入，可由 R2 执行 |
| **待办 13** | **`DONE`** | **`R1`** | `F4.2` | [`TODO-013` · 后端开放 `dir-*` 目录/选刊云收藏、`mergeDirectory` 迁移收藏与 `/api/saves/import`](./TODO-013.md)（合入 `8a839a1`） | `live/community.mjs`, `live/directory.mjs`, `live/api.mjs`, `test/live-circle.test.mjs` | **无（可由 R1 立即执行）** |
| **待办 14** | **`DONE`** | **`R1`** | `F4.3` | [`TODO-014` · 正式服前端跨视图统一收藏夹与一键导入合并本机游客收藏 UI](./TODO-014.md)（合入 43e1276） | `live/server.mjs`, `live/public/directory.js`, `live/public/discovery.js`, `live/public/main.css`, `test/live-browser.test.mjs` | 待办 13、15、18 已合入，同源 CSP 修复由 R1 接手 |
| **待办 15** | **`DONE`** | **`R2`** | `F1.3` | [`TODO-015` · 动态规范分享基址适配（消除硬编码 `sherlock-miller.github.io` 分享链接）](./TODO-015.md)（合入 `66664d6`） | `showcase/app.js`, `showcase/library/library.js`, `live/public/directory.js`, `test/public-circle.test.mjs` | **无（立即可并行）** |
| **待办 16** | **`DONE`** | **`R2`** | `F2.2` | [`TODO-016` · 选刊期号归档系统（`Vol.01 / Vol.02`）卷首语与 `#issue=` 单期分享视图](./TODO-016.md)（合入 `69bf642`） | `showcase/picks.js`, `showcase/app.js`, `showcase/style.css`, `showcase/index.html`, `test/showcase.test.mjs` | 待办 15 已合入，可由 R2 执行 |
| **待办 17** | **`DONE`** | **`R2`** | `F3.3` | [`TODO-017` · 连续逛首次冷启动「3 站微引导角标」与键盘/手势速查面板](./TODO-017.md)（合入 `481621a`） | `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | **无（立即可并行）** |
| **待办 18** | **`DONE`** | **`R2`** | `F9.1` | [`TODO-018` · 正式服 ICP 备案号页脚规范展示、撤下指引与外站跳转提示打磨](./TODO-018.md)（合入 `f522212`） | `live/public/index.html`, `live/public/account.js`, `live/public/main.css`, `docs/deployment.md`, `test/live-browser.test.mjs` | **无（立即可并行）** |
| **待办 19** | **`DONE`** | **`R1`** | `F9.2` | [`TODO-019` · `webshow-admin status` 运维健康巡检增强（待审积压、临期数、快照年龄摘要）](./TODO-019.md)（合入 `05cfe4d`） | `live/admin.mjs`, `test/live-boundaries.test.mjs` | **无（可由 R1 立即执行）** |
| **待办 20** | **`DONE`** | **`R2`** | `F11.1` | [`TODO-020` · 离线三阶封面采集与无头截图兜底引擎（`collect-covers.mjs`）](./TODO-020.md)（合入 `d89ac5b`） | `scripts/collect-covers.mjs`, `test/collect-covers.test.mjs` | **无（立即可并行）** |
| **待办 21** | **`DONE`** | **`R1`** | `F11.2` | [`TODO-021` · 四方静态封面契约升级、`showcase/covers.js` 共享渲染器与二进制分发底座](./TODO-021.md)（合入 `d7eb95d`） | `showcase/covers.js`, `showcase/covers-data.js`, `showcase/library/covers-data.js`, `live/directory.mjs`, `live/server.mjs`, `scripts/package-live.mjs`, `scripts/verify-gate.mjs`, `test/showcase.test.mjs`, `test/library.test.mjs` | 待办 13、17 已合入（R1 执行） |
| **待办 22** | **`DONE`** | **`R2`** | `F11.3` | [`TODO-022` · 公开选刊（`showcase/`）接入原站封面、纸质品牌卡与截图展示](./TODO-022.md)（合入 `37e60e8`） | `showcase/index.html`, `showcase/app.js`, `showcase/style.css`, `test/showcase.test.mjs` | 待办 15、16、21 已合入，可由 R2 执行 |
| **待办 23** | **`DONE`** | **`R2`** | `F11.4` | [`TODO-023` · 网站库、连续逛与大学圈（`showcase/library/`）接入真实封面与品牌卡展示](./TODO-023.md)（合入 `8b20040`） | `showcase/library/index.html`, `showcase/library/library.js`, `showcase/library/library.css`, `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | 待办 15、17、21 已合入，可由 R2 执行 |
| **待办 24** | **`DONE`** | **`R1`** | `F11.5` | [`TODO-024` · 正式服作品动态封面存储、安全路由、发现页渲染与审核撤下闭环](./TODO-024.md)（合入 `7d45989`） | `live/works.mjs`, `live/api.mjs`, `live/server.mjs`, `live/admin.mjs`, `live/public/discovery.js`, `live/public/main.css`, `test/live-browser.test.mjs`, `test/live-boundaries.test.mjs` | 待办 18、19、21 已合入（`R1` 已合入） |
| **待办 25** | **`DONE`** | **`R1`** | `F1.4` | [`TODO-025` · 共享首屏脚本与外观状态契约](./TODO-025.md)（合入 577fa4b） | `showcase/shell.js`, `live/directory.mjs`, `scripts/verify-gate.mjs`, `test/showcase.test.mjs` | 无 |
| **待办 26** | **`DONE`** | **`R2`** | `F3.4` | [`TODO-026` · 连续逛范围、回看与列表返回](./TODO-026.md)（合入 5a6b1da） | `showcase/library/stream.js`, `showcase/library/library.js`, `test/library.test.mjs` | 无 |
| **待办 27** | **`DONE`** | **`R2`** | `F3.4` | [`TODO-027` · 连续逛首屏导航与触屏布局](./TODO-027.md)（合入 c33a438） | `showcase/library/index.html`, `showcase/library/stream.css`, `test/flow-primary-nav.test.mjs` | 无 |
| **待办 28** | **`DONE`** | **`R2`** | `F1.4` | [`TODO-028` · 公开版基础配色、选刊和朋友页样式](./TODO-028.md)（合入 4215a29） | `showcase/style.css`, `showcase/community.css`, `test/paper-palette.test.mjs` | 无 |
| **待办 29** | **`DONE`** | **`R2`** | `F1.4` | [`TODO-029` · 账号版页面、表单与弹窗配色](./TODO-029.md)（合入 b3e081a） | `live/public/main.css`, `live/public/directory.css`, `test/live-palette.test.mjs` | 无 |
| **待办 30** | **`DONE`** | **`R2`** | `F1.4` | [`TODO-030` · 网站库、大学圈与圈子编辑器配色](./TODO-030.md)（合入 c6035e4） | `showcase/library/library.css`, `showcase/library/circles.css`, `test/directory-palette.test.mjs` | 无 |
| **待办 31** | **`DONE`** | **`R2`** | `F1.4` | [`TODO-031` · 朋友页接入外观与首页入口](./TODO-031.md)（合入 `91653a2`） | `showcase/community.html`, `showcase/community.css`, `test/community-appearance.test.mjs` | [025](./TODO-025.md)、[028](./TODO-028.md) |
| **待办 32** | **`DONE`** | **`R2`** | `F1.4` | [`TODO-032` · 目录、连续逛外观控件与账号导航桥接](./TODO-032.md)（合入 `af8cc83`） | `showcase/library/index.html`, `showcase/library/stream.css`, `live/public/directory.js`, `test/flow-shell.test.mjs` | [025](./TODO-025.md)、[026](./TODO-026.md)、[027](./TODO-027.md)、[028](./TODO-028.md)、[030](./TODO-030.md) |
| **待办 33** | **`DONE`** | **`R1`** | `F3.4` | [`TODO-033` · 公开版首页切换与选刊直达兼容](./TODO-033.md)（合入 `a5d9f35`） | `showcase/index.html`, `showcase/app.js`, `test/public-circle.test.mjs`, `test/showcase.test.mjs` | [032](./TODO-032.md) |
| **待办 34** | **`DONE`** | **`R1`** | `F3.4` | [`TODO-034` · 账号版首页切换、发现入口与发布冒烟](./TODO-034.md)（合入 `3288f44`） | `live/public/index.html`, `live/public/app.js`, `scripts/smoke-live.mjs`, `test/live-browser.test.mjs` | [029](./TODO-029.md)、[032](./TODO-032.md) |
| **待办 35** | **`DONE`** | **`R2`** | `F3.4` | [`TODO-035` · 双版首页与外观联合验收](./TODO-035.md)（合入 `fe07eb6`） | `test/home-appearance-e2e.test.mjs` | [031](./TODO-031.md)、[033](./TODO-033.md)、[034](./TODO-034.md) |

<a id="home-batch"></a>

### 首页与外观的并行分工

首批原始分组为 **025（R1）和 026、027、028、029、030（R2）**。当前可认领项以表中 READY 为准。当前可认领项以表中 READY 为准。当前可认领项以表中 READY 为准。当前可认领项以表中 READY 为准。当前可认领项以表中 READY 为准。当前可认领项以表中 READY 为准。每人独立 Worktree，分支名以各单文件头为准。所有任务的写入文件已按下列依赖隔离，禁止跨单顺手修改。

| 后续单 | 全部前置合入后解锁 | 负责范围 |
| :--- | :--- | :--- |
| 031 | 025、028 | 朋友页，可与 032 并行 |
| 032 | 025、026、027、028、030 | 目录与连续逛接入，复用账号桥接 |
| 033 | 032 | 公开版根入口 |
| 034 | 029、032 | 账号版根入口，与 033 并行 |
| 035 | 031、033、034 | 两版联合回归，覆盖 F3.4 和 F1.4 |

每次验收后由 R1 同步更新看板和对应文件头，检查所有前置均 DONE，再将下游 PLANNED 改为 READY。并行分支合并前在含已合入依赖的版本复验。035 通过前不宣告双版整体完成。

#### 共享接口与验收约定

- **入口**。在 CSP 和主题 meta 之后、首个样式前同步加载同源 shell.js，使用 data-entry。公开根 public 使用 shell.js，账号根 live 使用 /showcase/shell.js，目录 library 使用 ../shell.js，朋友 community 使用 shell.js。仅普通 HTTP(S) 部署根（路径以 / 结尾）且无 hash 和查询时进入流。public 目标为相对的 library/index.html#flow=1，live 目标为 /showcase/library/index.html#flow=1。后两种入口仅应用外观。明确选刊地址为 index.html，账号选刊为 /showcase/index.html，发现为 /#discover。无业务含义的推广参数可在后续需求明确后再处理。
- **外观**。脚本写入 document.documentElement.dataset.theme（light 或 dark），存储键 webshow.appearance 只取 system、light、dark。select[data-appearance] 以「外观」为可访问名称，三个值依次显示跟随系统、白天、夜间。首次默认 system。同步 color-scheme 与 theme-color，切换不刷新页面。禁脚本时仅 :root:not([data-theme]) 跟随深色媒体查询，手动选择优先。
- **颜色**。白天保持现有变量。夜间两端统一使用 --paper #191a17、--panel #242520、--light 和 --rule #f4efdf、--mute #c4bfaf、--edge #958f7f、--line #49493f、--accent #abe49d、--green #b9f783、--on-green #14200e。设计以正文对比度至少 4.5∶1 为准，封面和作品保留原色。
- **测试**。新增独立测试文件只放 test/ 下，复用项目夹具。涉及页面的任务检查 320、390、768、1280、1707 px 无横向溢出。旧入口用例迁到明确栏目时保留全部断言，并补上根地址新行为。R1 验收逐单运行含编号的全量门禁。

---

## 二、 待 R1 拆解的后续功能池（TODO-036 起）

以下功能按[总体路线图](../blueprint/02-architecture-and-roadmap.md)推进。编号、权限和可认领状态以第一节为准。

| 功能编号 | 所属史诗 | 功能模块名称 | 建议拆单颗粒度与目标权限 | 前置条件 |
| :--- | :--- | :--- | :--- | :--- |
| **`F6.3`** | E6 投稿漏斗 | 免登录「好站线索投递箱（`nominations`）」隔离缓冲池与审核台一键转待审稿 | 拆 2 单：后端契约(`R1`) + 前端入口与审核台(`R2`) | 排在首页与外观之后 |
| **`F7.1`** | E7 创作者网络 | `creator_profiles` 表、简介先审后发、`GET /api/users/:name` 与活跃作者 3 枚同行邀请配额后端 | 1 单（`min_role: R1`） | 建议在 `F6.3` 后端之后 |
| **`F7.2`** | E7 创作者网络 | `collections` & `collection_items` 云同步个人圈子与「站长邻站书单（Neighbours）」后端 | 1 单（`min_role: R1`） | 依赖 `F7.1` |
| **`F7.3`** | E7 创作者网络 | 创作者个人主页 UI、「顺着站长书单连续逛」入口与同行邀请码自助签发面板 | 拆 1~2 单（`min_role: R2`） | 依赖 `F7.2` |
| **`F8.2`** | E8 智能巡检 | 75 天临期预警队列、作者温和到期站内通知与一键确认申请续期后端/前端 | 拆 2 单：后端调度(`R1`) + 前端工作台(`R2`) | 待办 8 已合入，可由 R1 编拟 |
| **`F8.3`** | E8 智能巡检 | 审核台集成 `review-diff-brief` 变更差异简报视图与标准化双项核验快捷批注 | 1 单（`min_role: R2`） | 依赖 `待办 11` + `F8.2` |
| **`F5.3`** | E5 大学圈扩张 | 基于 `discover_campuses.py` 线索核验扩充第三批高校（达 30 所高校里程碑）及检索优化 | 可按批次拆多张 `R2` 数据核验单 | 依赖 `待办 3、6` |
| **`F10.1~2`** | E10 微试玩沙盒 | 「刷到即玩」300KB 跨源无权限隔离微网页沙箱协议与卡片挂载销毁容器 | Phase 4 启动时由 `R0` 安全评审后拆单 | Phase 1~3 核心稳定后 |
