---
id: 37
slug: nominations-ui
title: 免登录「好站线索投递箱」前端轻量入口与审核台一键转待审稿界面
status: PLANNED
min_role: R2
branch: task/todo-037-nominations-ui
allow:
  - live/public/discovery.js
  - live/public/review.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 037：免登录「好站线索投递箱」前端轻量入口与审核台一键转待审稿界面

## 1. 背景与预期效果
前置依赖：**待办 036（`TODO-036`）已合入 `main`**。

在后端隔离投递箱就绪后，本待办在正式服前端补齐双端界面：
1. **游客/读者轻量投递入口**：在发现页（`#discover`）顶部或投稿引导处提供克制的「投递好站线索」按钮，未登录游客点击后弹出极简表单（网址 + 进去先试哪一步/推荐看点 + 可选站名与高校线索），直接调用 `POST /api/nominations` 完成投递，无需邀请码；
2. **审核台「线索」分组**：在 `live/public/review.js` 新增「线索」标签页，展示 `data.nominations`，支持审核员点击「采纳并补全送审」（预填网址、站名、看点与默认读者代荐分类，提交 `POST /api/review/nominations/:id` `{ action: 'promote', ... }`）或「忽略」（`{ action: 'dismiss' }`）。

## 2. 必读上下文文件
- `docs/todo/TODO-036.md`（核对 `/api/nominations`、`/api/review` 与 `/api/review/nominations/:id` 精确字段名）
- `live/public/discovery.js`（发现页头部操作区与 `modal()` / `form()` 复用方式）
- `live/public/review.js`（`renderReview()`、`tabs` 构造与弹窗表单模式）
- `live/public/studio.js`（只读参考 `submissionChoices` 表单项与字段标签）
- `live/public/main.css`
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **发现页免登录线索投递入口（`live/public/discovery.js`）**：
   - 在发现页合适位置（如副标题操作行，不喧宾夺主）增加「投递好站线索」按钮（所有访客可见，尤其方便未登录游客）；
   - 点击打开 `modal('投递好站线索', ...)`：
     - 简明提示：`无需登录。线索仅进入审核员内部队列，人工实测通过后才会公开收录。`
     - 表单字段：`url`（公开页面地址 HTTPS，`type: 'url', max: 2048`）、`pitch`（进去先试哪一步 / 推荐看点，`type: 'textarea', max: 200`）、`title`（站名，选填，`max: 60, required: false`）、`campusHint`（高校线索，选填，`max: 40, required: false`）；
     - 提交调用 `request('/api/nominations', body)`，成功后 `close()` 并 `toast('线索已收到，感谢分享。')`。
2. **审核台「线索」分组与转稿弹窗（`live/public/review.js`）**：
   - 在 `renderReview(data, refresh)` 中新增 `nomination(item)` 渲染函数：展示标题（无则显示域名）、原站外链 `link(item.url, item.url)`、推荐看点 `text(item.pitch)`、高校线索（如有）与投递时间 `time(item.submittedAt)`；
   - 提供两个按钮：
     - `采纳并送审`（`primary`）：打开弹窗表单，预填 `name: item.title`、`description: item.pitch`、`author`（默认从 `item.url` 域名提取）、`type`/`language`/`device`/`login`（使用 `submissionChoices` 下拉）以及 `task`、`expected`、`consent` 复选框；提交 `post('/api/review/nominations/' + item.id, { action: 'promote', ...body })`；
     - `忽略`：经 `confirmAction` 确认后提交 `post('/api/review/nominations/' + item.id, { action: 'dismiss' })`；
   - 在 `tabs` 对象中加入 `线索: [data.nominations || [], nomination]`。
3. **样式与双主题兼容（`live/public/main.css`）**：
   - 仅使用现有语义 CSS 变量（`--paper`/`--panel`/`--light`/`--mute`/`--line`/`--accent`），确保白天与夜间主题正文对比度 `>= 4.5:1`，320px–1707px 无横向溢出。
4. **补充 Playwright 端到端测试（`test/live-browser.test.mjs`）**：
   - 游客未登录状态下在 `#discover` 打开「投递好站线索」提交一条合法 HTTPS 站点并断言成功提示；
   - 审核员登录进入 `#review`，切换到「线索」标签页看到该条目，测试「采纳并送审」成功将其转入「待审核」队列，并测试另一条线索「忽略」后从列表移除；
   - 校验 320px 窄屏与夜间模式下表单无横向溢出。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（包括 `live/*.mjs` 与 `docs/todo/**`）。
- 严禁使用 `innerHTML` 拼接用户输入的线索文案，一律通过 `el()` / `text()` / `link()` 安全构建 DOM。
- 严禁删除或放宽 `test/live-browser.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 37
node --test test/live-browser.test.mjs
```
