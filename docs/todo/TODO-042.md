---
id: 42
slug: collections-neighbours-backend
title: 云同步个人圈子与「站长邻站书单（collections）」先审后发后端
status: PLANNED
min_role: R1
branch: task/todo-042-collections-neighbours-backend
allow:
  - live/db.mjs
  - live/community.mjs
  - live/api.mjs
  - test/live-circle.test.mjs
verify:
  - node --test test/live-circle.test.mjs
  - npm run test:live
---

# 待办 042：云同步个人圈子与「站长邻站书单（`collections`）」先审后发后端

## 1. 背景与预期效果
前置依赖：**待办 041（`TODO-041`）已合入 `main`**。

依据总体实施方案 `F7.2`、第二章 2.2（`collections` & `collection_items` 表）与第三章 API 契约：本待办以同一套云同步策展表同时支撑「个人主题策展圈（`kind='circle'`，上限 24 站）」与「站长邻站书单（`kind='neighbours'`，上限 12 站，需至少拥有 1 件已认领在架作品）」，并严格执行「仅收录在架已核验站点 + 公开文案先审后发」合规铁律。

## 2. 必读上下文文件
- `docs/blueprint/02-architecture-and-roadmap.md`（第二章 2.2、第三章 `/api/collections` 与 `/api/review/collections/:id`）
- `live/db.mjs`（additive schema 与用户注销触发器）
- `live/directory.mjs`（只读复用 `resolveSaveTarget()` 校验目标网址是否为当前有效在架正式作品或公开目录站）
- `live/community.mjs`（`publicProfile()`、`moderation()`）
- `live/api.mjs`
- `test/live-circle.test.mjs`

## 3. 分步详细实施方案
1. **幂等补建 `collections` & `collection_items` 表（`live/db.mjs`）**：
   - 在 additive schema 中新增：
     ```sql
     CREATE TABLE IF NOT EXISTS collections (
       id TEXT PRIMARY KEY,
       owner INTEGER NOT NULL REFERENCES users,
       kind TEXT NOT NULL CHECK(kind IN ('circle','neighbours')),
       title TEXT NOT NULL,
       intro TEXT NOT NULL DEFAULT '',
       visibility TEXT NOT NULL DEFAULT 'private'
         CHECK(visibility IN ('private','pending_public','public')),
       updated INTEGER NOT NULL,
       reviewed INTEGER
     ) STRICT;
     CREATE INDEX IF NOT EXISTS collections_owner ON collections(owner, kind);
     CREATE INDEX IF NOT EXISTS collections_public ON collections(visibility, reviewed);

     CREATE TABLE IF NOT EXISTS collection_items (
       collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE,
       pos INTEGER NOT NULL CHECK(pos >= 0 AND pos < 24),
       target_url TEXT NOT NULL,
       note TEXT NOT NULL DEFAULT '',
       PRIMARY KEY(collection, pos),
       UNIQUE(collection, target_url)
     ) STRICT;
     ```
   - 在账号注销清理触发器中同步 `DELETE FROM collections WHERE owner=NEW.id;`（级联清理 `collection_items`）。
2. **策展圈与站长书单读写及审核逻辑（`live/community.mjs`）**：
   - 新增导出 `listCollections(db, user, query)`：
     - `?mine=1`：需已登录，返回本人全部 `collections` 及其 `items`；
     - `?id=<id>`：若为 `visibility='public'` 则游客可读；若为本人或审核员亦可读；否则返回 `404`；
     - `?public=1`（默认）：返回已过审 `visibility='public'` 的精选公开圈子列表（按 `reviewed DESC` 限 50 条，附创建者用户名）；
     - 展示 `items` 时仅返回当前仍有效在架（通过 `resolveSaveTarget(db, item.target_url)` 命中）的条目，自动过滤已下架或过期的站点。
   - 新增导出 `saveCollection(db, user, body)`：
     - 校验 `kind` 为 `'circle'` 或 `'neighbours'`；
     - 若 `kind === 'neighbours'`：校验该用户在 `works` 表至少有 1 条 `owner=user.id AND kind='author' AND status='active' AND verified_until>?`（无已认领在架作品返回 `403`），且每人最多 1 份 `neighbours` 书单、条目上限 `12` 条；
     - 若 `kind === 'circle'`：校验每人最多 `20` 个圈子、条目上限 `24` 条；
     - 校验 `title = input(body.title, '圈名', 40)`、`intro`（选填，<= 200 字）、`items` 为非空数组：逐条校验 `url` 必须命中 `resolveSaveTarget(db, url)`（未收录外链直接返回 `400`，严禁夹带私链！），按规范化 URL 去重，`note`（选填，<= 140 字）；
     - 可见性规则：`body.requestPublic === true` 时设为 `'pending_public'`（即便此前为 `'public'`，一旦编辑标题/导语/单站推荐语且请求公开，也必须重新回到 `'pending_public'` 经审核员复核！），否则设为 `'private'`；
     - 新建时生成 12 位 `base64url` 短 ID（`token(9)`），更新时校验 `owner === user.id`；原子重写 `collection_items`。
   - 新增导出 `deleteCollection(db, user, id)`：仅创建者本人或管理员可删除。
   - 新增导出 `reviewCollection(db, user, id, body)`：调用 `reviewer(user)`，禁止自审（`owner === user.id` 返回 `403`）；`decision === 'approve'` 置 `visibility='public', reviewed=Date.now()` 并通知创建者；`decision === 'reject'` 置 `visibility='private'` 并附原因通知创建者。
   - 在 `publicProfile(db, name, viewer, origin)` 中附加该创作者的已公开 `collections`（含 `neighbours` 书单）；在 `moderation(db, user)` 中附加待审 `collections`（`visibility='pending_public'`）。
3. **挂载 API 路由（`live/api.mjs`）**：
   - `GET /api/collections`（游客可查 `?public=1` 或公开 `?id=`；`?mine=1` 校验登录）→ `listCollections(db, user, searchParams)`；
   - `POST /api/collections`（`limit('collections:' + user.id, 20, 10 * 60000)`）→ `saveCollection(db, user, body)`；
   - `POST /api/collections/:id/delete` → `deleteCollection(db, user, id)`；
   - `POST /api/review/collections/:id` → `reviewCollection(db, user, id, body)`。
4. **补充自动化测试（`test/live-circle.test.mjs`）**：
   - 会员创建私有 `circle` 成功，尝试混入未收录外部 URL 返回 `400`；
   - 未认领用户尝试创建 `neighbours` 书单返回 `403`；已认领作者创建 `neighbours` 书单（<=12 站）并申请公开后进入 `pending_public`（此时游客不可见）；
   - 本人审核自己书单返回 `403`，另一名审核员批准后游客可通过 `GET /api/collections?id=...` 与 `GET /api/users/:name` 读取；再次编辑文案后自动退回 `pending_public`；
   - 验证删除权限（非本人普通会员返回 `403`/`404`，本人可删）。

## 4. 严禁触碰的边界与红线
- 严禁修改 `SCHEMA`（`PRAGMA user_version` 保持 `1`）。
- 严禁允许在 `collection_items` 中写入任何未在 WebShow 在架收录的外部 URL。
- 严禁让未经非本人审核员批准的圈名/导语/单站推荐语对其他访客公开可见。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R1 --todo 42 --full
node --test test/live-circle.test.mjs
```
