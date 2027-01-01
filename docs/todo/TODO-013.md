---
id: 13
slug: live-dir-saves-backend
title: 后端开放 dir-* 目录/选刊云收藏、mergeDirectory 迁移收藏与 /api/saves/import
status: READY
min_role: R1
branch: task/todo-013-live-dir-saves-backend
allow:
  - live/community.mjs
  - live/directory.mjs
  - live/api.mjs
  - test/live-circle.test.mjs
verify:
  - node --test test/live-circle.test.mjs
  - npm run test:live
---

# 待办 013：后端开放 `dir-*` 目录/选刊云收藏、`mergeDirectory` 迁移收藏与 `/api/saves/import`

## 1. 背景与预期效果
依据总体架构 `ADR-03（复用 dir-<hash> 外键体系实现全站统一云收藏）`：目前登录用户在正式服（`live/`）只能收藏正式作品表中的 `works.id`，对 `/showcase/`（选刊）和 `/showcase/library/`（13,515 站目录与大学圈）中的 `dir-<hash>` 站点，后端 `interaction()` 仅允许评论与评论举报，禁止云收藏；同时本机游客收藏无法批量同步到云端账号。

本待办打通后端全站统一云收藏能力：
1. 允许登录用户对有效在架的 `dir-<hash>` 条目执行 `save`（收藏/取消收藏），并按需创建轻量目录占位行满足外键约束；
2. 当某目录站点日后通过正式作品审核触发 `mergeDirectory(db, work)` 时，自动将其 `reactions` 收藏记录无缝迁移至正式 `work.id`（避免重复主键冲突）；
3. 新增 `POST /api/saves/import` 接口，支持登录用户将本机浏览器收藏的 HTTPS 网址批量校验并合并写入云端 `reactions`（优先映射到已过审正式 `works.id`，否则映射到有效在架的 `dir-<hash>`）。

## 2. 必读上下文文件
- `live/community.mjs`（精读 `preferences()`、`interaction()`）
- `live/directory.mjs`（精读 `catalogue()`、`directoryEntry()`、`directoryWork()`、`mergeDirectory()`）
- `live/api.mjs`（精读 `createAPI()` 写路由、限流 `limit()` 与 `POST /api/works/:id/:action` 分发）
- `live/db.mjs`（只读核对 `reactions(user, work, kind, at)` 主键与外键约束）
- `test/live-circle.test.mjs`

## 3. 分步详细实施方案
1. **开放 `dir-*` 云收藏与外键占位（`live/community.mjs`）**：
   - 在 `interaction(db, user, id, action, body)` 中：
     - 放宽 `directory`（`id.startsWith('dir-')`）的允许动作：允许 `action === 'comment'`、`action === 'save'` 以及 `(action === 'report' && body.comment)`；其余动作（如 `like`、`open`、非评论举报）继续返回 `400`。
     - 调用 `directoryWork(db, id, action === 'comment' || (action === 'save' && body.on === true))`：仅在真正写入收藏（`body.on === true`）或发表评论时按需创建占位 `works` 行；取消收藏（`body.on === false`）无需创建新行，直接删除 `reactions` 对应记录即可（若条目仍在目录中，先校验 `directoryWork(db, id, false)`，若条目已到期但用户曾收藏过，取消收藏也应允许安全删除自己的 `reactions` 行）。
   - 在 `preferences(db, user)` 中：
     - 保持现有 `likes`、`saves`（作品 ID 数组，含 `dir-*`）与 `unread` 字段 100% 向后兼容；
     - 可附加只读字段 `savedDirectory`（仅针对 `saves` 中 `dir-*` 且仍在有效目录中的条目，返回 `[{ id, name, url }]`，已到期或已转正的条目自动跳过），供前端（待办 14）在「收藏」页直接展示目录收藏而无需额外拉取 2MB 静态库。
2. **作品转正时无缝迁移收藏（`live/directory.mjs`）**：
   - 在 `mergeDirectory(db, work)` 中：
     - 除迁移 `comments`、`reports`、`notices` 外，同步迁移 `reactions`：
       ```js
       db.prepare(
         `INSERT OR IGNORE INTO reactions(user,work,kind,at)
          SELECT user,?,kind,at FROM reactions WHERE work=?`
       ).run(work.id, id)
       db.prepare('DELETE FROM reactions WHERE work=?').run(id)
       ```
     - 确保即便同一用户既收藏了 `dir-<hash>` 又收藏了刚过审的正式 `work.id`，`INSERT OR IGNORE` 也不会触发主键冲突，且旧 `dir-<hash>` 行随后可安全 `DELETE FROM works WHERE id=?`。
   - 导出辅助函数 `resolveSaveTarget(db, rawUrl)`（或封装在 `directory.mjs` 中）：
     - 严格校验 `rawUrl` 为无凭证的 `https://` URL，标准化后：
       1. 若存在对应已过审在架正式作品（`status='active' AND kind!='lab' AND reviewed IS NOT NULL`），返回 `{ id: work.id, directory: false }`；
       2. 否则若在有效未过期 `catalogue()` 中，返回 `{ id: dirId, directory: true }`；
       3. 否则返回 `null`（忽略失效、过期、非 HTTPS 或未收录网址，绝不报错中断整批导入）。
3. **新增批量导入本机收藏接口（`live/api.mjs` + `live/community.mjs`）**：
   - 在 `live/api.mjs` 中增加 `POST /api/saves/import`（需已登录 `requireUser(user)`）：
     - 限流：`limit('saves-import:' + user.id, 6, 10 * 60000)`；
     - 校验 `body.urls` 为数组且长度 `<= 200`（超限或非数组返回 `400`）；
     - 在 `atomic(db, ...)` 事务内调用 `importSaves(db, user, body.urls)`：逐条调用 `resolveSaveTarget`，对命中的 `directory: true` 条目调用 `directoryWork(db, target.id, true)`，统一执行 `INSERT OR IGNORE INTO reactions(user, work, kind, at) VALUES (?, ?, 'save', ?)`；
     - 返回 `{ imported, skipped, ...preferences(db, user) }`（其中 `imported` 为本次新增条数，`skipped` 为无效/已存在条数）。
4. **补充自动化回归测试（`test/live-circle.test.mjs`）**：
   - 测试登录用户对有效目录站点 `dir-*` 收藏与取消收藏，校验 `preferences` 返回的 `saves` 与 `savedDirectory`；
   - 测试目录站点 `dir-*` 收藏后，该 URL 通过正式作品审核触发 `mergeDirectory()`：断言原收藏记录无缝迁移至新 `work.id`（且重复收藏不报错，旧 `dir-*` 占位行被清理）；
   - 测试 `POST /api/saves/import`：混合传入已过审正式站 URL、有效目录站 URL、未收录/HTTP/过期 URL，断言仅有效在架条目被导入，非法网址被安全忽略，超 200 条返回 `400`。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/db.mjs` 表结构（完全复用现有 `works` 与 `reactions` 表）。
- 严禁删除或放宽 `test/live-circle.test.mjs` 既有断言。
- 严禁在 `importSaves` 中为未收录的任意外链创建 `works` 行（杜绝污染数据库）。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 13 --full
node --test test/live-circle.test.mjs
```
