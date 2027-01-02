---
id: 43
slug: creator-profile-neighbours-ui
title: 创作者个人主页、站长邻站书单连续逛入口与同行邀请发码面板 UI
status: PLANNED
min_role: R2
branch: task/todo-043-creator-profile-neighbours-ui
allow:
  - live/public/circle.js
  - live/public/discovery.js
  - live/public/review.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 043：创作者个人主页、站长邻站书单连续逛入口与同行邀请发码面板 UI

## 1. 背景与预期效果
前置依赖：**待办 040（`TODO-040`）与待办 042（`TODO-042`）均已合入 `main`**。

在创作者资料、同行邀请配额与云同步圈子/站长书单后端全部就绪后，本待办落地完整的前端体验：
1. **丰富创作者个人主页弹窗（`live/public/circle.js`）**：点击任意作品/评论旁的作者名时，调用 `GET /api/users/:name` 展示已过审简介、高校标签、代表作与在架作品，以及「站长邻站书单（Neighbours）」与「顺着站长书单连续逛」跳转入口；
2. **个人资料编辑与同行邀请发码面板（`live/public/circle.js`）**：登录用户可在「朋友/我的圈子」头部进入「编辑简介与书单」与「同行邀请码（剩余 N 枚）」，一键签发 7 天单次会员邀请码并用 `copyBox()` 复制；
3. **审核台补齐「简介与书单」待审队列（`live/public/review.js`）**：审核员可在审核台一键批准或退回创作者新简介（`POST /api/review/profiles/:userId`）与申请公开的个人圈子/站长书单（`POST /api/review/collections/:id`）；
4. **发现页作品卡串联创作者入口（`live/public/discovery.js`）**：确保作品卡署名点击顺畅打开新版创作者主页。

## 2. 必读上下文文件
- `docs/todo/TODO-041.md` & `docs/todo/TODO-042.md`（核对精确 API 路径与返回数据结构）
- `live/public/circle.js`（精读 `profile()`、`personButton()`、`renderCircle()`）
- `live/public/discovery.js`（作品详情中 `personButton()` 调用处）
- `live/public/review.js`（`renderReview()` `tabs` 结构）
- `live/public/main.css`
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **新版创作者主页与「顺着站长书单连续逛」（`live/public/circle.js`）**：
   - 升级 `profile(person)`：异步拉取 `GET /api/users/` + `encodeURIComponent(person.name)`，展示：
     - 用户名、关注按钮、高校标签（如有）、已过审简介（若有）；
     - 在架作品列表（代表作置顶标注）；
     - 若存在已公开的 `neighbours` 书单：渲染「站长邻站书单」板块（展示书单导语、每站标题与站长一句话私房推荐语、外站链接），并提供「顺着书单连续逛」按钮（将该书单中属于目录的域名拼为 `/showcase/library/index.html#list=<书单名>&hosts=<hosts>&flow=1` 打开连续逛，或直接逐站浏览）。
2. **个人资料、站长书单编辑与同行邀请发码面板（`live/public/circle.js`）**：
   - 在 `renderCircle(data)` 头部操作行新增：
     - `我的资料与书单` 按钮：弹出面板支持编辑简介（展示审核中提示 `pendingBio`）、高校标签与置顶代表作（提交 `POST /api/profile`），并可管理本人的云圈子/站长邻站书单（调用 `GET /api/collections?mine=1`、`POST /api/collections`、`POST /api/collections/:id/delete`）；
     - 若 `state.profile?.inviteQuota > 0`（或已从 `/api/session` 获取），展示 `邀请同行 (剩余 N)` 按钮：点击确认后调用 `POST /api/invites/member`，以 `copyBox(code)` 展示一次性 7 天邀请码并刷新剩余配额。
3. **审核台新增「简介与书单」审核分组（`live/public/review.js`）**：
   - 在 `renderReview(data, refresh)` 中新增 `简介与书单` 分组，渲染 `data.profiles || []`（支持通过/退回 `POST /api/review/profiles/:userId`）与 `data.collections || []`（展示圈名、类型、导语与条目清单，支持通过/退回 `POST /api/review/collections/:id`），本人条目禁用自审。
4. **样式与浏览器回归测试（`live/public/main.css`, `live/public/discovery.js`, `test/live-browser.test.mjs`）**：
   - 保持纸质选刊美学与白天/夜间对比度 `>= 4.5:1`，320px–1707px 零横向溢出；
   - 在 `test/live-browser.test.mjs` 补充完整端到端流程：创作者提交简介与站长书单申公 → 审核员在审核台「简介与书单」批准 → 访客点击作者名看到已过审简介与邻站书单 → 创作者签发 1 枚同行邀请码并验证配额减少。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（包括 `live/*.mjs` 与 `docs/todo/**`）。
- 严禁使用 `innerHTML` 渲染简介、书单名称或推荐语。
- 严禁删除或放宽 `test/live-browser.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 43
node --test test/live-browser.test.mjs
```
