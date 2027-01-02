---
id: 36
slug: nominations-backend
title: 免登录「好站线索投递箱（nominations）」隔离池与审核转稿后端
status: READY
min_role: R1
branch: task/todo-036-nominations-backend
allow:
  - live/db.mjs
  - live/works.mjs
  - live/community.mjs
  - live/api.mjs
  - test/live-boundaries.test.mjs
verify:
  - node --test test/live-boundaries.test.mjs
  - npm run test:live
---

# 待办 036：免登录「好站线索投递箱（`nominations`）」隔离池与审核转稿后端

## 1. 背景与预期效果
依据总体实施方案 `F6.3` 与 `ADR-05（只增不毁 Additive SQLite 演进）`：当前游客发现好站后必须先拿到邀请码注册登录才能投稿，冷启动转化门槛偏高。

本待办在后端建立严格隔离的免登录「好站线索投递箱」：
1. 在 `live/db.mjs` 幂等补建 `nominations` `STRICT` 表，保持 `PRAGMA user_version = 1` 不变；
2. 开放免登录 `POST /api/nominations` 写入入口，严格执行 IP 限流（`5 次 / 小时`）、`externalURL()` 公网 HTTPS 清洗、已收录 `works` 排重与未处理池上限 `500` 条防塞爆磁盘；
3. **严禁向游客或普通会员提供任何读取 `nominations` 的接口**，彻底杜绝被用作暗链留言板；
4. 在审核台 `GET /api/review` 返回 `nominations` 待处理线索列表，并新增 `POST /api/review/nominations/:id` 支持审核员一键忽略（`dismiss`）或补全元数据转为正式待审稿（`promote`）。

## 2. 必读上下文文件
- `docs/blueprint/02-architecture-and-roadmap.md`（第二章 2.3 `nominations` 表契约、第三章 `/api/nominations` 与 `/api/review/nominations/:id` 契约）
- `live/db.mjs`（精读 `openDB()` 与 `socialSchema` 幂等建表模式）
- `live/works.mjs`（精读 `submit()`、`details()`、`record()`、`externalURL()`）
- `live/community.mjs`（精读 `moderation()`、`positiveId()`）
- `live/api.mjs`（精读 `createAPI()` 中免登录写路由 `action === 'open'` 与审核员写路由）
- `test/live-boundaries.test.mjs`

## 3. 分步详细实施方案
1. **幂等补建 `nominations` 表（`live/db.mjs`）**：
   - 在 `socialSchema`（或紧随其后的 additive schema 常量，由 `openDB()` 在 `!readOnly` 时原子执行）新增：
     ```sql
     CREATE TABLE IF NOT EXISTS nominations (
       id INTEGER PRIMARY KEY,
       url TEXT NOT NULL UNIQUE,
       title TEXT NOT NULL DEFAULT '',
       pitch TEXT NOT NULL,
       campus_hint TEXT NOT NULL DEFAULT '',
       submitted_at INTEGER NOT NULL,
       status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','promoted','dismissed')),
       handled_by INTEGER REFERENCES users,
       handled_at INTEGER
     ) STRICT;
     CREATE INDEX IF NOT EXISTS nominations_status ON nominations(status, id);
     ```
   - 在 `cleanup(db, now)` 中追加清理超过 180 天的已处理线索：`DELETE FROM nominations WHERE status!='pending' AND handled_at<?`（`now - 180 * DAY`）。
2. **线索提交与审核转稿核心逻辑（`live/works.mjs`）**：
   - 新增导出 `nominate(db, body, origin)`：
     - 用 `externalURL(input(body.url, '公开页面地址', 2048))` 校验并清洗 URL；拒绝同源本站 hostname（与 `submit()` 一致）；
     - 校验 `pitch = input(body.pitch, '推荐看点', 200)` 必填；`title`（选填，非空时用 `input(body.title, '站名', 60)`）与 `campusHint`（选填，非空时用 `input(body.campusHint, '学校线索', 40)`）；
     - 检查 `works` 表若已存在同 `url.href`，返回 `409`（提示该页面已有记录）；检查 `nominations` 表若已存在同 `url.href`（含 `pending`/`promoted`），返回 `409`（提示该线索已收到）；
     - 检查 `SELECT count(*) AS n FROM nominations WHERE status='pending'`，若 `n >= 500` 返回 `503`（提示线索池暂满，请稍后再试）；
     - 写入 `nominations(url, title, pitch, campus_hint, submitted_at)` 并返回 `{ ok: true }`（不回显自增 `id` 以外的内部状态）。
   - 新增导出 `handleNomination(db, user, rawId, body, origin)`：
     - 调用 `reviewer(user)` 校验审核权限，校验 `id = positiveId(rawId)`；
     - 查 `SELECT * FROM nominations WHERE id=? AND status='pending'`，不存在则 `fail(409, '该线索已处理或不存在。')`；
     - 当 `body.action === 'dismiss'`：更新 `status='dismissed', handled_by=user.id, handled_at=Date.now()`，写入 `logEvent(db, user.id, '忽略线索', String(id))`，返回 `{ ok: true }`；
     - 当 `body.action === 'promote'`：复用 `details(body)` 校验完整投稿字段（`consent: true`、`name`、`author`、`type`、`language`、`device`、`login`、`task`、`description`、`expected`），检查 `works` 表排重，以 `owner = user.id`、`kind = 'reader'`、`status = 'pending'` 插入新作品并调用 `record(db, workId, user.id, '采纳线索送审')`（注意：新作品仍须另一名审核员按交叉审核规则批准，不跳过自审限制！），同时更新 `nominations` 为 `status='promoted', handled_by=user.id, handled_at=Date.now()`，返回 `{ ok: true, id: workId }`；
     - 其余 `action` 返回 `400`。
3. **审核队列输出与 API 路由（`live/community.mjs` & `live/api.mjs`）**：
   - 在 `live/community.mjs` 的 `moderation(db, user)` 返回对象中新增 `nominations` 字段：
     `SELECT id,url,title,pitch,campus_hint AS campusHint,submitted_at AS submittedAt FROM nominations WHERE status='pending' ORDER BY id LIMIT 100`。
   - 在 `live/api.mjs` 的 `POST` 同源头与 JSON 校验之后、`requireUser(user)` 之前接入：
     - `if (path === '/api/nominations')`：执行 `limit('nominate:' + client, 5, 3600000)`，在 `atomic(db, () => nominate(db, body, config.origin))` 中处理并返回（允许未登录游客提交；已登录用户因上方已过 CSRF 校验也可正常提交）。
   - 在 `requireUser(user)` 之后的 `atomic(db, ...)` 块中接入：
     - `const nom = path.match(/^\/api\/review\/nominations\/(\d+)$/)` → 调用 `handleNomination(db, user, Number(nom[1]), body, config.origin)`。
4. **补充边界与权限测试（`test/live-boundaries.test.mjs`）**：
   - 游客免登录提交合法 HTTPS 线索成功返回 `{ ok: true }`；非法 HTTP/内网/含凭据/同源 URL 返回 `400`；重复 URL 或已收录作品 URL 返回 `409`；
   - 同一 IP 连续提交超过 5 次/小时触发 `429`；
   - 普通会员与游客访问 `/api/review` 或 `POST /api/review/nominations/:id` 均被 `401/403` 拦截，确认零公开读取通道；
   - 审核员在 `GET /api/review` 可见待处理线索，验证 `dismiss` 与 `promote`（转稿后进入 `works` 的 `pending` 队列，且采纳者本人无法自审通过）。

## 4. 严禁触碰的边界与红线
- 严禁修改 `SCHEMA`（`PRAGMA user_version` 必须保持 `1`），必须以 `CREATE TABLE IF NOT EXISTS ... STRICT` 幂等补建。
- 严禁暴露任何游客/普通会员可读 `nominations` 的接口。
- 严禁删除或放宽 `test/live-boundaries.test.mjs` 中的既有断言。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R1 --todo 36 --full
node --test test/live-boundaries.test.mjs
```
