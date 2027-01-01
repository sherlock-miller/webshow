---
id: 17
slug: flow-cold-start-guide
title: 连续逛首次冷启动「3 站微引导角标」与键盘/手势速查面板
status: READY
min_role: R2
branch: task/todo-017-flow-cold-start-guide
allow:
  - showcase/library/stream.js
  - showcase/library/stream.css
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs
---

# 待办 017：连续逛首次冷启动「3 站微引导角标」与键盘/手势速查面板

## 1. 背景与预期效果
首次进入连续逛（`#flow=1`）的新访客，往往不知道可以直接上滑/滚轮/方向键换站，也不清楚点开原站试一步后再回来收藏或调偏好会让后续推荐更贴合兴趣。但 WebShow 坚持纸质选刊的克制美学，**绝不能用遮屏的新手引导弹窗或浮层打断阅读**。

本待办在连续逛底部/顶部信息区加入极轻量的纸质微引导与按需展开的快捷键速查面板：
1. 新访客首次进入连续逛的前 3 站，在卡片区温和展示一行可关闭的微引导角标（第 1–2 站提示“上滑或按 ↓ 换下一站 · 点开原站试一步”；刷到第 3 站提示“逛满 3 站了，遇到喜欢的点收藏，或在偏好里调语言”），看过 3 站或点击关闭后记入 `localStorage` 不再打扰；
2. 提供一个按需点击展开（或按 `?` 键触发）的轻量快捷键/手势速查小面板（如 `↑/↓` 切换、`←` 回到上一站、空格/回车打开原站、手势上滑换站），按 `Esc` 或再次点击关闭，零遮罩、320px–1707px 无溢出。

## 2. 必读上下文文件
- `showcase/library/stream.js`（完整阅读 `createStream()`、`enter()`、`paint()`、`leave()`、键盘监听与偏好面板结构）
- `showcase/library/stream.css`（查看 `.flow` 布局、底部操作栏与窄屏响应式样式）
- `showcase/library/index.html`（只读查看 `#spot`、`#hint`、`#scope` 等已有 DOM 结构——注意本单不修改 `index.html`，全部通过 `stream.js` 动态挂载）
- `test/library.test.mjs`

## 3. 分步详细实施方案
1. **冷启动 3 站微引导状态与无干扰展示（`showcase/library/stream.js`）**：
   - 复用现有 `webshow-stream-v1` 的 `localStorage` 对象（向后兼容新增可选字段 `guidedDone: boolean`，若浏览器禁用 `localStorage` 则仅在当前会话内存中记录，绝不抛错）；
   - 当 `!guidedDone` 时，在进入连续逛并绘制卡片（`paint()`）时统计本次连续逛步数 `stepCount`（1、2、3）：
     - 在 `#spot` 或 `#flowBar` 合适位置动态挂载 `<div id="flowGuide" class="flow-guide" role="status">`（包含一行简洁纯文本提示与一个 `×` 关闭按钮 `aria-label="关闭提示"`）；
     - `stepCount <= 2`：提示 `上滑或按 ↓ 换下一站 · 点进原站试一步`（触屏设备优先提“上滑换站”，桌面端提“滚轮或 ↓ 换下一站”）；
     - `stepCount === 3`：提示 `已逛 3 站：遇到喜欢的点「收藏」，或在「偏好」里微调语言。` 并将 `guidedDone = true` 写入持久化（第 4 站起自动隐藏）；
     - 点击关闭按钮立即隐藏并持久化 `guidedDone = true`；退出连续逛（`leave()`）时自动隐藏。
2. **按需展开的键盘/手势速查面板（`showcase/library/stream.js` + `showcase/library/stream.css`）**：
   - 在连续逛控制区动态添加一个克制的 `?` / 「操作说明」按钮（`id="flowHelp"`，`aria-expanded="false"`）及对应轻量浮层/折叠卡片（`id="flowShortcuts"`，`hidden`）；
   - 列出真实支持的操作（与 `stream.js` 现有键盘/手势监听 100% 一致，不虚构未实现快捷键）：`↓ / 滚轮 / 上滑` 下一站、`↑ / 下滑` 上一站、`Esc` 退出连续逛或关闭面板、`?` 打开/关闭说明；
   - 按 `?` 键（输入聚焦或弹窗打开时忽略）可切换显示，按 `Esc` 优先关闭速查面板而不直接退出连续逛；
   - 在 `showcase/library/stream.css` 中采用暖纸底色、细边框与高对比度文字，确保 320px 手机窄屏下绝不产生横向溢出或遮挡原站打开按钮。
3. **补充浏览器回归测试（`test/library.test.mjs`）**：
   - 新访客首次进入 `#flow=1`：断言 `#flowGuide` 可见，切到第 3 站文案更新，切到第 4 站自动消失，刷新页面再次进入不再出现；
   - 点击 `#flowHelp`（及按 `?` / `Esc`）断言 `#flowShortcuts` 正确展开与收起，且 390px 窄屏无横向滚动溢出；
   - 禁用 `localStorage` 场景下进入连续逛不报错，关闭提示在当前会话生效。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/library/index.html`（所有新元素由 `stream.js` 动态挂载，保持静态 HTML 骨架稳定）。
- 严禁引入任何外部资源或使用 `innerHTML` 拼接动态文本。
- 严禁删改 `test/library.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 17
node --test test/library.test.mjs
```
