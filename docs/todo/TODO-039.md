---
id: 39
slug: expiring-renewal-ui
title: 审核台「临期复核」分组与作者工作台一键申请续期 UI
status: PLANNED
min_role: R2
branch: task/todo-039-expiring-renewal-ui
allow:
  - live/public/review.js
  - live/public/studio.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 039：审核台「临期复核」分组与作者工作台一键申请续期 UI

## 1. 背景与预期效果
前置依赖：**待办 037（`TODO-037`）与待办 038（`TODO-038`）均已合入 `main`**。

在后端临期预警与 `POST /api/works/:id/renew` 就绪后，本待办在审核台与作者工作台落地直观交互：
1. **审核台「临期复核」分组**：在 `live/public/review.js` 新增「临期复核」标签页，聚合所有 `status === 'active'` 且 `expiringSoon || renewRequested` 的作品（优先将已提交续期申请的作品排在前面），卡片清晰标出剩余天数与作者续期说明，审核员点「重新核对」通过即可延续下一个 90 天周期；
2. **作者工作台一键续期入口**：在 `live/public/studio.js` 中，对已认领且进入临期窗口（距到期 `<= 21` 天）的在架作品，展示到期剩余天数提示与「申请续期」按钮（已申请则显示「已申请续期，等待复核」状态标签）。

## 2. 必读上下文文件
- `docs/todo/TODO-038.md`（核对 `expiresAt`、`expiringSoon`、`renewRequested` 与 `POST /api/works/:id/renew` 契约）
- `live/public/review.js`（`reviewCard()`、`tabs`）
- `live/public/studio.js`（`entry()`、`renderStudio()` 操作按钮区）
- `live/public/main.css`
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **审核台临期复核分组与徽标（`live/public/review.js`）**：
   - 在 `reviewCard(item)` 中：
     - 若 `item.expiresAt && item.status === 'active'`，在状态提示区显示到期日与剩余天数（`Math.max(0, Math.ceil((item.expiresAt - Date.now()) / 86400000))` 天）；
     - 若 `item.renewRequested`，醒目渲染一条纸质提示卡（如 `el('p', 'notice-inline', '作者已申请续期：' + item.renewRequested.note)`）；
   - 在 `tabs` 中新增 `临期复核` 分组（位于 `待复核` 之后）：
     - 筛选 `data.works.filter((w) => w.status === 'active' && (w.expiringSoon || w.renewRequested))`，按 `Boolean(b.renewRequested) - Boolean(a.renewRequested) || (a.expiresAt - b.expiresAt)` 排序。
2. **作者工作台一键申请续期（`live/public/studio.js`）**：
   - 定义窗口常量 `const RENEW_WINDOW_MS = 21 * 86400000`；
   - 在 `renderStudio(items, refresh)` 渲染每条在架外站作品卡片时：
     - 若 `item.status === 'active' && item.expiresAt && item.expiresAt - Date.now() <= RENEW_WINDOW_MS`：
       - 展示剩余天数提示；
       - 若 `item.renewRequested` 已有记录，显示 `el('span', 'tag pending', '已申请续期')`；
       - 否则若 `item.verifiedUntil > Date.now()`（已认领作者），增加 `button('申请续期', () => renew(item), 'primary')`，点击弹出 `modal('申请续期', ...)`，表单含 `note`（确认原站核心操作未变或补充近况，`type: 'textarea', max: 240`），提交 `request(actionPath(item, 'renew'), body)`，成功后刷新并 `toast('续期申请已提交，审核员将尽快复核。')`。
3. **样式与无障碍（`live/public/main.css`）**：
   - 为续期说明提示条补少量基于现有变量的纸质样式，保持白天/夜间对比度 `>= 4.5:1`，320px–1707px 零横向溢出。
4. **补充浏览器测试（`test/live-browser.test.mjs`）**：
   - 构造一条已认领且距 90 天到期剩 10 天的在架作品：
     - 作者进入 `#studio` 看到「申请续期」按钮，填写说明提交后按钮变为「已申请续期」状态；
     - 另一名审核员进入 `#review` 切换到「临期复核」分组看到该作品及作者续期说明，完成复审通过后作品移出「临期复核」分组。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件。
- 严禁删除或放宽 `test/live-browser.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 39
node --test test/live-browser.test.mjs
```
