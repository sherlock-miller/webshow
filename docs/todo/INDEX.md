# WebShow 待办任务总看板 (Todo Master Index)

> **权限与更新规则**：
> 1. **`R2`（专项研发执行权限）**：对本目录所有文件**只读**。收到“继续项目开发 → `R2`”后，读取下表中 `状态 = READY` 且 `最低权限 = R2` 的条目（同时用 `git branch --list "task/*"` 检查是否已有在途分支），向主理人展示并询问执行哪个编号。
> 2. **`R1`（主审合并与核心攻坚权限）**：可认领 `最低权限 = R1` 的核心待办；**负责在将任何已完成分支合入 `main` 时，将对应待办状态更新为 `DONE`（并填入合入 commit 短哈希）**。
> 3. **`R0`（总架构与规划权限）**：负责按 [`_TEMPLATE.md`](./_TEMPLATE.md) 规范编写新功能详细实施方案并追加编号待办。

---

## 当前待办列表（按编号指派，如：“待办 3”）

| 待办编号 | 状态 | 最低权限 | 并行批次与依赖说明 | 任务标题与实施方案链接 | 允许修改文件范围（摘要） |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **待办 1** | `READY` | **`R1`** | **批次 0**（优先收口既有在途分支） | [`TODO-001` · 审查并合入在途性能优化分支 `optimize/2027-01-review`](./TODO-001.md) | 合入审查 `showcase/comments.js`、`community.js`、`library/library.js` 等 6 文件 |
| **待办 2** | `READY` | **`R1`** | **批次 1 · 独立可并行** | [`TODO-002` · 建立显式 HTML 插槽契约，消除 `live/server.mjs` 正则替换耦合](./TODO-002.md) | `live/server.mjs`、`showcase/index.html`、`showcase/library/index.html`、`live/public/directory.js`、`test/live-browser.test.mjs` |
| **待办 3** | `READY` | **`R2`** | **批次 1 · 独立可并行**（与待办 2/4/5/6/8/10/11 零文件冲突） | [`TODO-003` · 大学圈第二批高校个人站线索核验与扩充（新增 6 所高校）](./TODO-003.md) | `showcase/library/campuses.js`、`showcase/library/circles.js`、`docs/circles.md` |
| **待办 4** | `READY` | **`R2`** | **批次 1 · 独立可并行**（与待办 2/3/5/6/8/10/11 零文件冲突） | [`TODO-004` · 连续逛（Flow Mode）移动端原站往返状态恢复与触屏防误触加固](./TODO-004.md) | `showcase/library/stream.js`、`showcase/library/stream.css`、`test/library.test.mjs` |
| **待办 5** | `READY` | **`R2`** | **批次 1 · 独立可并行**（与待办 2/3/4/6/8/10/11 零文件冲突） | [`TODO-005` · 第二期主题选刊《课本上没法拖动的那张图》6 件交互作品与矢量题图](./TODO-005.md) | `showcase/picks.js`、`showcase/prints.js`、`docs/field-notes.md` |
| **待办 6** | `READY` | **`R2`** | **批次 1 · 独立可并行**（与待办 2/3/4/5/8/10/11 零文件冲突） | [`TODO-006` · 离线高校友链图谱半自动线索挖掘脚本（`discover_campuses.py`）](./TODO-006.md) | `scripts/library/discover_campuses.py`、`scripts/library/test_library.py` |
| **待办 7** | `READY` | **`R1`** | **批次 2**（建议在 **待办 1、待办 4** 合入后执行） | [`TODO-007` · 网站库「首屏种子优先起播 + 后台空闲渐进水合」秒开改造](./TODO-007.md) | `showcase/library/library.js`、`showcase/library/stream.js`、`scripts/library/export_sites.py`、`test/library.test.mjs` |
| **待办 8** | `READY` | **`R2`** | **批次 1/2 · 独立可并行**（与静态版全部待办零冲突） | [`TODO-008` · 账号版「30 秒一步链接快投（读者代荐极简模式）」交互升级](./TODO-008.md) | `live/public/studio.js`、`live/public/main.css`、`test/live-browser.test.mjs` |
| **待办 9** | `READY` | **`R1`** | **批次 2**（建议在 **待办 8** 合入后执行；涉及 `L0` 探测边界） | [`TODO-009` · 根域名 `.well-known/webshow.txt` 作者认领双通道与防越权校验](./TODO-009.md) | `live/probe.mjs`、`live/works.mjs`、`live/public/studio.js`、`test/live-boundaries.test.mjs`、`docs/live-guide.md` |
| **待办 10** | `READY` | **`R2`** | **批次 1/2 · 独立可并行**（纯新增独立导出工具与测试，零冲突） | [`TODO-010` · `live` 审核库到 `showcase` 公开选刊的只读脱敏导出工具](./TODO-010.md) | `scripts/export-showcase-picks.mjs`、`test/export-showcase.test.mjs` |
| **待办 11** | `READY` | **`R2`** | **批次 1/2 · 独立可并行**（纯新增独立巡检简报工具与测试，零冲突） | [`TODO-011` · 外站版本变更差异对比与复审简报生成器（`review-diff-brief.mjs`）](./TODO-011.md) | `scripts/review-diff-brief.mjs`、`test/review-diff-brief.test.mjs` |
| **待办 12** | `READY` | **`R2`** | **批次 3**（建议在 **待办 1、待办 4、待办 7** 合入后执行） | [`TODO-012` · 收藏夹跨格式零锁定导出（标准浏览器书签 HTML + JSON）](./TODO-012.md) | `showcase/library/library.js`、`live/public/discovery.js`、`test/library.test.mjs` |

---

## 高并发指派速查（当前可立即同时开启 7 个 `R2` 终端互不干扰！）
在**批次 1** 阶段，以下 **6 项 `R2` 待办** 的修改文件集合**完全正交、零重叠**，主理人可同时在多个客户端分别指派：
- **待办 3**（大学圈扩充）
- **待办 4**（连续逛移动端往返与防误触）
- **待办 5**（第二期互动选刊与题图）
- **待办 6**（Python 友链线索挖掘器）
- **待办 8**（账号版一步链接快投界面）
- **待办 10**（动静一体脱敏导出工具） / **待办 11**（外站变更复审简报工具）
