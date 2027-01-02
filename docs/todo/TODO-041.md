---
id: 41
slug: creator-profiles-invites-backend
title: creator_profiles 创作者资料、简介先审后发与 3 枚同行邀请配额后端
status: PLANNED
min_role: R1
branch: task/todo-041-creator-profiles-invites-backend
allow:
  - live/db.mjs
  - live/auth.mjs
  - live/works.mjs
  - live/community.mjs
  - live/api.mjs
  - test/live.test.mjs
verify:
  - node --test test/live.test.mjs
  - npm run test:live
---

# 待办 041：`creator_profiles` 创作者资料、简介先审后发与 3 枚同行邀请配额后端

## 1. 背景与预期效果
前置依赖：**待办 038（`TODO-038`）已合入 `main`**。

依据总体实施方案 `F7.1`、第二章 2.1（`creator_profiles` 表）与第三章 API 契约：目前用户缺少公开的创作者个人资料（简介、代表作、高校标签），且新会员注册只能由管理员签发邀请码，无法形成高质量创作者同行裂变。

本待办完成创作者资料与配额裂变后端：
1. 在 `live/db.mjs` 幂等补建 `creator_profiles` `STRICT` 表（并在账号注销触发器 `clear_social` 中同步清理），保持 `PRAGMA user_version = 1`；
2. 实现**活跃作者首次自动获赠 3 枚邀请配额**：当会员首次有自荐作品过审（`kind='author' AND status='active'`）或首次完成原站目录认领（`verified_until > now`）时，若其从未获赠过初始配额（可用 `quota_granted` 或 `events` 去重），自动赋予 `invite_quota = 3`；
3. 实现 `GET /api/users/:name`（公开创作者主页数据）、`POST /api/profile`（更新代表作/高校标签；非空 `bio` 写入 `pending_bio` 先审后发，清空 `bio` 立即生效）、`POST /api/review/profiles/:userId`（非本人审核员审核简介）与 `POST /api/invites/member`（扣减 1 点配额签发 7 天单次普通会员邀请码）。

## 2. 必读上下文文件
- `docs/blueprint/02-architecture-and-roadmap.md`（第二章 2.1、第三章 `/api/users/:name`、`/api/profile`、`/api/invites/member`、`/api/review/profiles/:userId`）
- `live/db.mjs`（`socialSchema`、`clear_social` 触发器）
- `live/auth.mjs`（`issueInvite()` 当前调用 `admin(issuer)`，需扩展支持受控会员发码）
- `live/works.mjs`（`reviewWork()` 首次过审节点）
- `live/checks.mjs`（只读核对 `grant()` 认领生效位置，必要时由 `works.mjs` 或共用函数触发配额授予）
- `live/community.mjs` & `live/api.mjs`
- `test/live.test.mjs`

## 3. 分步详细实施方案
1. **幂等补建 `creator_profiles` 表（`live/db.mjs`）**：
   - 在 additive schema 中新增：
     ```sql
     CREATE TABLE IF NOT EXISTS creator_profiles (
       user INTEGER PRIMARY KEY REFERENCES users,
       bio TEXT NOT NULL DEFAULT '',
       pending_bio TEXT,
       bio_updated INTEGER NOT NULL DEFAULT 0,
       campus TEXT NOT NULL DEFAULT '',
       featured_work TEXT REFERENCES works ON DELETE SET NULL,
       invite_quota INTEGER NOT NULL DEFAULT 0,
       quota_granted INTEGER NOT NULL DEFAULT 0
     ) STRICT;
     ```
   - 新增触发器 `clear_creator_profile AFTER UPDATE OF state ON users WHEN NEW.state='deleted'`：执行 `DELETE FROM creator_profiles WHERE user=NEW.id;`。
2. **受控会员邀请码签发（`live/auth.mjs`）**：
   - 新增导出 `issueMemberInvite(db, issuer)`（或在 `issueInvite` 增加受控参数，**严禁**放宽原有 `issueInvite(db, issuer, role)` 的 `admin(issuer)` 检查）：
     - 校验 `issuer` 为有效已登录用户，强制 `role = 'member'`、有效期 `7 * DAY`；
     - 在同一事务内原子扣减 `UPDATE creator_profiles SET invite_quota=invite_quota-1 WHERE user=? AND invite_quota>0`，若 `changes === 0` 则 `fail(403, '当前没有可用的同行邀请配额。')`；
     - 写入 `invites(hash, id, expires, role, issued_by)` 与 `logEvent(db, issuer.id, '创作者签发邀请码', id, 'member')`，返回 `{ code, id, expires, remaining }`。
3. **自动配额授予与资料/审核逻辑（`live/works.mjs` & `live/community.mjs`）**：
   - 新增幂等辅助函数 `grantCreatorQuota(db, userId)`：
     - `INSERT OR IGNORE INTO creator_profiles(user) VALUES(?)`；
     - `UPDATE creator_profiles SET invite_quota=invite_quota+3, quota_granted=1 WHERE user=? AND quota_granted=0`；
     - 若 `changes > 0`，记录 `logEvent(db, null, '授予同行邀请配额', String(userId), '3')` 并 `notify(db, userId, '恭喜作品过审，你已获得 3 枚同行邀请码配额，可在「朋友/个人资料」中签发。')`。
   - 在 `live/works.mjs` 的 `reviewWork()` 批准 `work.kind === 'author' && work.owner` 时调用 `grantCreatorQuota(db, work.owner)`；同时在 `GET /api/session` 或 `profile` 读取时若检测到用户已拥有 `verified_until > now` 的认领作品且 `quota_granted=0` 也可安全补授（确保不改动 `live/checks.mjs`）。
   - 在 `live/community.mjs` 新增：
     - `publicProfile(db, name, viewer, origin)`：按 `u.name = name AND u.state = 'active'` 查用户、绑定 GitHub、`creator_profiles`（仅返回已过审 `bio`、`campus`、`featured_work`；若 `viewer?.id === u.id` 额外返回 `pendingBio` 与 `inviteQuota`）及其在架自荐/已认领作品列表；
     - `updateProfile(db, user, body)`：校验 `bio`（选填，<= 160 字；为空字符串则同时清空 `bio` 与 `pending_bio`；非空且不同于当前 `bio` 则写入 `pending_bio` 与 `bio_updated` 等待审核）、`campus`（选填，<= 24 字）、`featuredWork`（选填，必须属于本人且在架 `status='active'`）；
     - `reviewProfile(db, user, targetUserId, body)`：调用 `reviewer(user)`，禁止自审（`targetUserId === user.id` 返回 `403`），`decision === 'approve'` 时将 `pending_bio` 转正到 `bio` 并清空 `pending_bio`；`decision === 'reject'` 时清空 `pending_bio` 并通知原因；
     - 在 `moderation(db, user)` 中新增 `profiles` 列表返回所有 `pending_bio IS NOT NULL` 的待审简介。
4. **挂载 API 路由（`live/api.mjs`）**：
   - `GET /api/users/:name`（免登录可读，注意对路径参数 `decodeURIComponent` 并校验合法用户名）→ `publicProfile(db, name, user, origin)`；
   - `GET /api/session` 中附加登录用户自身的 `profile` 摘要（`bio, pendingBio, campus, featuredWork, inviteQuota`）；
   - `POST /api/profile`（`limit('profile:' + user.id, 10, 10 * 60000)`）→ `updateProfile(db, user, body)`；
   - `POST /api/invites/member`（`limit('member-invite:' + user.id, 5, 3600000)`）→ `issueMemberInvite(db, user)`；
   - `POST /api/review/profiles/:userId` → `reviewProfile(db, user, positiveId(Number(id)), body)`。
5. **补充自动化测试（`test/live.test.mjs`）**：
   - 验证普通新会员 `inviteQuota === 0`，调用 `/api/invites/member` 返回 `403`；
   - 自荐作品首次过审后自动获得 `3` 枚配额，第二次过审不重复叠加；
   - 会员成功签发邀请码后配额递减至 `2`，且该邀请码可成功注册新普通会员、不可注册管理员；
   - 验证简介先审后发：`POST /api/profile` 提交新简介后 `GET /api/users/:name` 对游客仍不展示未审文案，本人不能自审，另一名审核员通过后公开可见；清空简介立即生效。

## 4. 严禁触碰的边界与红线
- 严禁修改 `SCHEMA`（`PRAGMA user_version` 保持 `1`）。
- 严禁允许普通会员通过 `/api/invites/member` 签发 `reviewer` 或 `admin` 邀请码。
- 严禁删除或放宽 `test/live.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R1 --todo 41 --full
node --test test/live.test.mjs
```
