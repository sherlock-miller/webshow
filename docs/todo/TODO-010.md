---
id: 10
slug: live-to-showcase-exporter
title: live 审核库到 showcase 公开选刊的只读脱敏导出工具
status: READY
min_role: R2
branch: task/todo-010-live-to-showcase-exporter
allow:
  - scripts/export-showcase-picks.mjs
  - test/export-showcase.test.mjs
verify:
  - node --test test/export-showcase.test.mjs
---

# 待办 010：`live` 审核库到 `showcase` 公开选刊的只读脱敏导出工具

## 1. 背景与预期效果
按照蓝图 `ADR-04（动静一体出版流水线）`，当真实创作者在阿里云正式服（`live/` SQLite）提交独立网站并通过双人交叉审核后，我们需要一套安全、零隐私泄漏的自动化 CLI 导出工具，把符合上架条件的正式服外站作品一键导出为可直接审阅并合入 `showcase/picks.js` 与 `docs/field-notes.md` 的标准化候选数据，彻底打通动态社区与静态边缘选刊的数据断层。

## 2. 必读上下文文件
- `live/db.mjs`（**只读**了解 `works`、`history` 表结构及 `openDB(dir, { readOnly: true })` 用法）
- `live/works.mjs`（**只读**了解 `works.data` JSON 字段与 90 天 `REVIEW_LIFE` 有效期逻辑）
- `showcase/picks.js`（查看公开选刊条目的标准字段格式）
- `docs/field-notes.md`（查看核验记录格式）

## 3. 分步详细实施方案
1. **实现纯只读脱敏导出模块与 CLI（`scripts/export-showcase-picks.mjs`）**：
   - 导出核心纯函数 `exportApprovedPicks(db, { now = Date.now() } = {})` 并提供 CLI 入口（如 `node scripts/export-showcase-picks.mjs <sqlite所在目录>`，结果打印到标准输出或写入 `.verification/` 指定文件，绝不自动覆盖线上数据库）：
   - **只读与完整性校验**：CLI 调用 `openDB(dir, { readOnly: true })` 打开快照目录，确保绝对不会对业务库产生任何写操作或 WAL 变更。
   - **严格筛选条件**：
     - 仅筛选 `status = 'active'`、`kind != 'lab'`（排除内置演示作品）、`url LIKE 'https://%'` 且无查询串（符合 `test/showcase.test.mjs` URL 规范）、且 `reviewed > now - 90 * DAY`（在 90 天有效核验期内）的已过审外站作品。
   - **白名单脱敏投影（Zero-PII Guarantee）**：
     - 仅提取公开展示所需的白名单字段：生成稳定规范的候选 `id`（由域名/标题转小写短横线 slug `^[a-z][a-z0-9-]*$`）、`title`/`name`、`author`、`url`、`kind`/`type`、`languages`（从 `language` 拆分规范化）、`checked`（将 `reviewed` 时间戳按北京时间 `Asia/Shanghai` 格式化为 `YYYY-MM-DD`）、`intro`（来自 `description`）、`task`（融合 `task` 与 `expected`）以及最近一次 `审核通过` 的公开核验摘要。
     - **严禁读取或输出**：`users` 表内部账号 ID、密码哈希、恢复码、邀请码、`visits` 点击统计表、未审核通过的草稿/退回意见、举报记录或待审评论！
2. **编写完备的独立自动化测试（`test/export-showcase.test.mjs`）**：
   - 利用 `test/live-helper.mjs` 的 `fixture(t)` 在临时隔离目录创建含管理员、投稿人、审核员、待审稿、已撤回稿、过期稿（`reviewed` 超过 91 天）、内置 `lab` 作品以及新过审外站作品的真实 SQLite 库；
   - 调用 `exportApprovedPicks` 断言：
     1. 仅有效期内已过审外站作品被导出，待审/暂停/撤回/超期/`lab` 作品全部被精准排除；
     2. 导出的 JSON 序列化文本中**零包含**任何用户恢复码、会话令牌、内部 UUID owner、点击统计或草稿敏感词；
     3. 导出条目的 `id`、`url`、`checked` 日期格式 100% 满足 `showcase/picks.js` 校验规则。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/db.mjs`、`showcase/picks.js` 或任何 `allow` 白名单外文件。
- 严禁使用任何第三方 npm 库。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R2 --todo 10
node --test test/export-showcase.test.mjs
```
