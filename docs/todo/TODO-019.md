---
id: 19
slug: admin-status-health-summary
title: webshow-admin status 运维健康巡检增强（待审积压、临期数、快照年龄摘要）
status: READY
min_role: R1
branch: task/todo-019-admin-status-health-summary
allow:
  - live/admin.mjs
  - test/live-boundaries.test.mjs
verify:
  - node --test test/live-boundaries.test.mjs
---

# 待办 019：`webshow-admin status` 运维健康巡检增强（待审积压、临期数、快照年龄摘要）

## 1. 背景与预期效果
单人运维阿里云 ECS 正式服时，主理人希望每天执行一次 `node live/admin.mjs status`（或 `webshow-admin status`）就能在 5 秒内一眼看清全站健康状况，而无需手动登录后台逐个标签页排查。

目前 `live/admin.mjs` 的 `status` 命令仅输出 `time`、`integrity`、`users`、`works` 和原始 `maintenance` 时间戳数组。本待办在不破坏既有字段兼容性的前提下，为 `status` 增加面向运维的 `health` 摘要对象：
- 待审核积压统计（待审作品、待审评论、未处理反馈、待确认认领）；
- 作品临期与巡检异常统计（距 90 天复审大限不足 15 天的临期在架外站数、当前巡检异常 `failures > 0` 或内容变动 `changed = 1` 的在架外站数）；
- 备份与巡检心跳时效（距上次 `backup` 与 `tick` 的小时数 `backupAgeHours` / `tickAgeMinutes`，以及是否触发告警列表 `alerts`）。

## 2. 必读上下文文件
- `live/admin.mjs`（精读 `runAdmin()` 第 100–125 行 `command === 'status'` 分支）
- `live/checks.mjs`（只读确认 `REVIEW_LIFE = 90 * DAY` 与 `maintenance` 中 `tick`/`backup` 键名）
- `live/db.mjs`（只读核对 `works`、`comments`、`reports`、`claims` 表字段）
- `test/live-boundaries.test.mjs`

## 3. 分步详细实施方案
1. **在 `live/admin.mjs` 中新增 `health` 运维巡检摘要**：
   - 保留既有顶层字段 `time`、`integrity`、`users`、`works`、`maintenance` 100% 不变；
   - 新增 `health` 对象（全部为只读聚合 SQL 查询，绝不写库，确保时间回退场景下 `status` 依然安全可用）：
     - `now = Date.now()`，`expiringBefore = now - 75 * DAY`（即距 90 天到期不足 15 天）；
     - `pending`：
       - `works`: `SELECT COUNT(*) n FROM works WHERE status='pending' AND kind!='lab'`
       - `comments`: `SELECT COUNT(*) n FROM comments WHERE status='pending'`
       - `reports`: `SELECT COUNT(*) n FROM reports WHERE resolution IS NULL`
       - `claims`: `SELECT COUNT(*) n FROM claims c JOIN works w ON c.work=w.id JOIN users u ON c.user=u.id WHERE c.proved IS NOT NULL AND c.expires>? AND w.status IN ('active','paused') AND u.state='active'`
     - `expiringSoon`: `SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND reviewed IS NOT NULL AND reviewed<=?`（参数 `expiringBefore`）
     - `failingChecks`: `SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND failures>0`
     - `changedWorks`: `SELECT COUNT(*) n FROM works WHERE status='active' AND kind!='lab' AND changed=1`
     - `backupAgeHours`: 若 `maintenance` 存在 `backup` 记录，计算 `Math.max(0, Math.round(((now - backupAt) / 3600000) * 10) / 10)`，否则 `null`；
     - `tickAgeMinutes`: 若 `maintenance` 存在 `tick` 记录，计算 `Math.max(0, Math.round(((now - tickAt) / 60000) * 10) / 10)`，否则 `null`；
     - `alerts`: 确定性字符串数组，命中以下条件时自动追加：
       - `backupAgeHours === null || backupAgeHours > 36` → `'BACKUP_STALE'`
       - `pending.reports > 0` → `'UNRESOLVED_REPORTS'`
       - `expiringSoon > 0` → `'WORKS_EXPIRING_SOON'`
       - `failingChecks > 0` → `'CHECKS_FAILING'`
   - 确保 JSON 输出中绝不包含任何用户隐私、密钥、恢复码或具体评论正文。
2. **补充单元测试（`test/live-boundaries.test.mjs`）**：
   - 在临时隔离库中构造：1 条待审投稿、1 条待审评论、1 条未处理反馈、1 条 80 天前复核的临期在架外站（`reviewed = now - 80 * DAY`）、1 条 `failures = 2` 的异常外站，以及过期的 `backup` 时间戳（40 小时前）；
   - 调用 `runAdmin(['status'], dir)` 断言：
     1. 既有字段 `integrity === 'ok'`、`users`、`works`、`maintenance` 保持完整；
     2. `health.pending`、`health.expiringSoon`、`health.failingChecks`、`health.backupAgeHours` 数值精确；
     3. `health.alerts` 精准包含 `BACKUP_STALE`、`UNRESOLVED_REPORTS`、`WORKS_EXPIRING_SOON`、`CHECKS_FAILING`；
     4. 执行 `runAdmin(['backup', backupDir], dir)` 后再次调用 `status`，`BACKUP_STALE` 自动消除且 `backupAgeHours < 1`。

## 4. 严禁触碰的边界与红线
- 严禁修改 `status` 命令的只读特性（不得调用 `checkClock(db)` 导致时间回退时管理员无法排查状态）。
- 严禁输出任何 PII 或敏感令牌。
- 严禁删改 `test/live-boundaries.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 19 --full
node --test test/live-boundaries.test.mjs
```
