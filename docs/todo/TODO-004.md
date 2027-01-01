---
id: 4
slug: flow-mobile-return
title: 连续逛（Flow Mode）移动端原站往返状态恢复与触屏防误触加固
status: READY
min_role: R2
branch: task/todo-004-flow-mobile-return
allow:
  - showcase/library/stream.js
  - showcase/library/stream.css
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs
---

# 待办 004：连续逛（Flow Mode）移动端原站往返状态恢复与触屏防误触加固

## 1. 背景与预期效果
「连续逛（`#flow=1`）」的核心用户旅程是：**刷到感兴趣卡片 → 点击「打开原站」体验 → 通过手机浏览器后退键或标签切换返回 WebShow → 无缝接着往下刷**。在移动端真实使用中需加固两个细节：
1. 从原站通过移动端 `bfcache`（`pageshow` 事件）或当前页恢复时，必须 100% 保持离开前的当前站点卡片、`before` 回看历史栈（至少最近 20 条会话级持久化）以及焦点/收藏状态同步；
2. 窄屏（`320px`–`390px`）下，当卡片文本较长出现内部滚动，或在底部按钮附近微滑时，需精细处理触摸位移阈值与垂直滚动边界，防止用户阅读长提示文本时误触发“上滑换下一站”，同时保证题图区滑动切卡干脆利落。

## 2. 必读上下文文件
- `showcase/library/stream.js`（完整阅读，重点关注 `keepTab()`、`sessionStorage` 存储字段、触摸事件 `touchstart`/`touchend` 处理及 URL Hash 恢复逻辑）
- `showcase/library/stream.css`（关注移动端视口布局、按钮触控区尺寸与溢出处理）
- `test/library.test.mjs`（查看现有连续逛测试用例与触屏模拟写法）

## 3. 分步详细实施方案
1. **升级会话级回看栈与当前卡状态持久化（`showcase/library/stream.js`）**：
   - 在 `keepTab()` 存入 `sessionStorage`（键 `webshow-stream-v1`）的数据结构中，向后兼容地新增最近回看序列 `trail`（保存 `before` 栈最近 24 个站点的 `host` 列表及当前活动站点的 `current` host）；
   - 当页面在同一标签页刷新或从外站后退重新加载进入 `#flow=1` 时，若 URL 或 `sessionStorage` 能匹配当前筛选范围内的有效站点，不仅恢复当前卡片，还自动恢复 `before` 回看栈，使用户刷新或从原站返回后**下滑/按 `↑` 键仍能回看刚才刷过的上一张卡**！
   - 监听 `window.addEventListener('pageshow', (e) => { ... })`，当 `e.persisted` 为真时同步刷新当前卡片的收藏状态（避免在另一标签页更改收藏后显示滞后），且绝不重置当前浏览流。
2. **窄屏触控防误触与热区优化（`stream.js` + `stream.css`）**：
   - 检查触摸手势逻辑：当 `touchstart` 发生在可垂直滚动的文本简介容器内，且该容器尚未滚到顶（下滑时 `scrollTop > 0`）或尚未滚到底（上滑时 `scrollTop + clientHeight < scrollHeight - 2`）时，优先放行原生文字滚动，不触发切卡；在题图区（picture/cover）滑动或容器已达边界且垂直净位移 `>= 44px`（且垂直位移显著大于水平位移 `Math.abs(dy) > Math.abs(dx) * 1.3`）时干净触发切卡。
   - 在 `stream.css` 中检查 `320px` 与 `390px` 宽度下底部操作栏（打开原站、收藏、不感兴趣、上/下一站）的按钮点击热区与间距，确保不发生横向溢出（`scrollWidth <= clientWidth`）且按钮不挤压截断核心操作文案。
3. **新增自动化浏览器回归测试（`test/library.test.mjs`）**：
   - 在 `test/library.test.mjs` 末尾新增测试：在 `390×844` 触屏视口进入 `#flow=1`，连续前进 2 张卡片后执行 `page.reload()`，断言不仅停留在第 3 张卡片，而且点击“上一张 / 下滑回看”能准确退回刷新前的第 2 张、第 1 张卡片；同时校验 `320px` 视口下连续逛卡片与底栏零横向溢出。

## 4. 严禁触碰的边界与红线
- **严禁删除、修改或 `.skip` `test/library.test.mjs` 中任何既有测试用例！**
- `sessionStorage` 读取必须保持 `try / catch` 容错，确保隐私无痕模式禁用 Storage 时页面依然零报错正常运行。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 4
node --test test/library.test.mjs
```
