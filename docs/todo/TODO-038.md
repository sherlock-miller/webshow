---
id: 38
slug: expiring-renewal-backend
title: 75 天临期预警通知、审核台临期队列与作者一键申请续期后端
status: PLANNED
min_role: R1
branch: task/todo-038-expiring-renewal-backend
allow:
  - live/checks.mjs
  - live/works.mjs
  - live/api.mjs
  - test/live-boundaries.test.mjs
verify:
  - node --test test/live-boundaries.test.mjs
  - npm run test:live
---

# 待办 038：75 天临期预警通知、审核台临期队列与作者一键申请续期后端

## 1. 背景与预期效果
前置依赖：**待办 036（`TODO-036`）已合入 `main`**（避免并行修改 `live/works.mjs` 与 `live/api.mjs`）。

依据总体实施方案 `F8.2`：目前外站人工复审有效期为 `90` 天（`REVIEW_LIFE = 90 * DAY`），到期后 `expireReviews()` 直接静默暂停推荐，作者与审核员事前无预警，容易导致好站无声掉线。

本待办建立 75 天临期预警与续期闭环后端：
1. 在 `live/checks.mjs` 中新增常量 `RENEW_WINDOW = 15 * DAY`（第 75 天起进入临期窗口）与 `warnExpiringReviews(db, now)`：对在架、距 90 天到期不足 15 天且本复审周期内尚未发送过临期提醒的站，向作者发送**仅此一次**的温和站内通知（写入 `events` 或 `history` 去重，绝不重复骚扰）；
2. 新增 `POST /api/works/:id/renew`：距到期不足 21 天（`RENEW_REQUEST_WINDOW = 21 * DAY`）时，已认领作者（`owner === user.id && verified_until > now`）可提交 `{ note }` 确认原站核心任务仍正常、申请快速续期复核，写入 `history`（`action = '申请续期'`）并标记高亮；
3. 在 `reviewQueue()` 与 `studio()` 中返回 `expiresAt`、`expiringSoon`（距到期 <= 15 天）及 `renewRequested`（最近一次复审后是否提交过续期申请）字段，供前端（待办 39）渲染临期复核分组与续期入口。

## 2. 必读上下文文件
- `live/checks.mjs`（精读 `REVIEW_LIFE`、`expireReviews()`、`createChecks().tick()`）
- `live/works.mjs`（精读 `privateWork()`、`studio()`、`reviewQueue()`、`editWork()`、`reviewWork()`）
- `live/api.mjs`（精读 `POST /api/works/:id/:action` 分发与限流）
- `test/live-boundaries.test.mjs`

## 3. 分步详细实施方案
1. **75 天临期温和提醒去重调度（`live/checks.mjs`）**：
   - 导出常量 `export const RENEW_WINDOW = 15 * DAY` 与 `export const RENEW_REQUEST_WINDOW = 21 * DAY`；
   - 新增导出 `warnExpiringReviews(db, now)`：
     - 查询 `status='active' AND kind!='lab' AND reviewed IS NOT NULL AND reviewed <= now - (REVIEW_LIFE - RENEW_WINDOW) AND reviewed > now - REVIEW_LIFE`；
     - 对每条命中作品，检查是否已存在 `events` 记录 `action='临期提醒' AND target=row.id AND at>=row.reviewed`（以 `row.reviewed` 为本周期基准，续期复审通过刷新 `reviewed` 后下个周期自然可再提醒一次，零新表、零重复骚扰！）；
     - 若未提醒过：写入 `logEvent(db, null, '临期提醒', row.id)`，若有 `row.owner` 则调用 `notify(db, row.owner, '《' + JSON.parse(row.data).name + '》距 90 天复审到期不足 15 天，若核心操作未变可在投稿记录中一键申请续期。', row.id)`；
   - 在 `createChecks().tick()` 的 `atomic(db, () => { expireReviews(db, time); warnExpiringReviews(db, time) })` 中联动调用。
2. **临期状态投影与作者一键申请续期（`live/works.mjs` & `live/api.mjs`）**：
   - 在 `privateWork(db, row)` 中补充计算（不破坏原有字段）：
     - `expiresAt`: `row.kind !== 'lab' && row.reviewed ? row.reviewed + REVIEW_LIFE : null`
     - `expiringSoon`: `Boolean(row.status === 'active' && row.kind !== 'lab' && row.reviewed && row.reviewed <= Date.now() - (REVIEW_LIFE - RENEW_WINDOW))`
     - `renewRequested`: 通过 `history` 判断是否存在 `at >= (row.reviewed ?? 0) AND action = '申请续期'` 的记录（返回最近申请的 `{ at, note }` 或 `null`）；
   - 新增导出 `requestRenew(db, id, user, body)`：
     - 查 `SELECT * FROM works WHERE id=? AND owner=? AND kind!='lab'`，不存在返回 `404`；
     - 校验 `work.verified_until > Date.now()`（未认领返回 `403`，提示需先完成目录认领）；
     - 校验 `work.status === 'active'` 且 `work.reviewed && work.reviewed <= Date.now() - (REVIEW_LIFE - RENEW_REQUEST_WINDOW)`（未进入距到期 21 天窗口返回 `409`）；
     - 检查本周期（`at >= work.reviewed`）是否已存在 `action = '申请续期'`，若已申请过返回 `409`（防止刷屏）；
     - 校验 `note = input(body.note, '续期说明', 240)`，调用 `record(db, id, user.id, '申请续期', note)`，返回 `{ ok: true, id }`；
   - 在 `live/api.mjs` 中为 `action === 'renew'` 增加路由与限流 `limit('renew:' + user.id, 10, 3600000)`，调用 `requestRenew(db, id, user, body)`。
3. **补充自动化测试（`test/live-boundaries.test.mjs`）**：
   - 测试距到期 14 天（第 76 天）运行两次 `warnExpiringReviews()`：断言仅产生 1 条站内通知与 1 条 `临期提醒` 事件，不重复发通知；
   - 测试未认领作者或未满 69 天（距到期 > 21 天）调用 `POST /api/works/:id/renew` 分别被 `403` 与 `409` 拦截；
   - 测试已认领作者在临期窗口调用 `POST /api/works/:id/renew` 成功，校验 `reviewQueue` 返回 `expiringSoon: true` 与 `renewRequested` 内容；重复申请返回 `409`；复审通过刷新 `reviewed` 后 `expiringSoon` 与 `renewRequested` 自动清零。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/db.mjs` 表结构（完全利用既有 `works`、`events`、`history`、`notices`）。
- 严禁删除或放宽 `test/live-boundaries.test.mjs` 中的既有断言。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R1 --todo 38 --full
node --test test/live-boundaries.test.mjs
```
