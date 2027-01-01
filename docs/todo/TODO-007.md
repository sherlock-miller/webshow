---
id: 7
slug: library-progressive-boot
title: 网站库「首屏种子优先起播 + 后台空闲渐进水合」秒开改造
status: READY
min_role: R1
branch: task/todo-007-library-progressive-boot
allow:
  - showcase/library/library.js
  - showcase/library/stream.js
  - scripts/library/export_sites.py
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs test/public-circle.test.mjs test/showcase.test.mjs
  - python scripts/library/test_library.py
---

# 待办 007：网站库「首屏种子优先起播 + 后台空闲渐进水合」秒开改造

## 1. 背景与预期效果
待办 1（`04dd985`）与待办 4（`5b39a0b`）均已合入 `main`，可由 `R1` 执行。

目前 `showcase/library/sites.js` 包含 13,471 条站点（1.97 MB），打开网站库或连续逛（`#flow=1`）时主线程需要同步遍历完整数组初始化全部条目后才能渲染第一屏，在低端手机上仍会产生明显的主线程阻塞。

在不新增静态文件名（零变动保持四方静态目录白名单！）的前提下，通过**头部高优排序导出 + 分批时间切片水合（Time-Sliced Hydration）**，将首屏主线程同步计算耗时压降至 **< 25ms**，实现连续逛与首屏列表“瞬间起播”。

## 2. 必读上下文文件
- `showcase/library/library.js`（完整阅读初始化、列表渲染、筛选与深链接定位逻辑）
- `showcase/library/stream.js`（阅读 `build()` 与候选桶构建逻辑）
- `scripts/library/export_sites.py`（查看导出排序策略）
- `test/library.test.mjs`

## 3. 分步详细实施方案
1. **数据头部的确定性种子排序确认（`scripts/library/export_sites.py`）**：
   - 确保带原创中文探索提示（`note` 非空）的高质量引导条目与多主题均衡种子位于导出数组前部（保持确定性 SHA-256 辅助排序，绝不引入第三方热度榜单，且重复导出完全幂等）。
2. **主线程分帧水合与按需精确直达（`showcase/library/library.js` + `stream.js`）**：
   - 若启动 URL 带有单站分享深链接（`#site=...`）、指定搜索词或圈子筛选，直接执行针对性快速扫描命中目标站点，确保分享链接首帧 100% 精确展示，绝不闪现“未找到”；
   - 常规首屏列表或 `#flow=1` 启动时，首帧同步水合前 `600` 条高优种子站点 + 全部 `campuses` 大学圈站点即可立即渲染首屏与启动连续逛，剩余条目通过 `requestIdleCallback`（回退 `setTimeout(..., 0)`）按每批 `2500` 条无感补齐全库计数、筛选器与连续逛候选桶（补齐时不得打断用户正在阅读的当前卡片或输入框焦点！）；
   - 当用户在全量水合完成前主动触发搜索、切换冷门语言（如法文/日文）或读取全量统计时，自动立即同步冲刷剩余未水合批次，保证筛选结果计数与同步模式 100% 完全一致！
3. **性能与一致性回归测试（`test/library.test.mjs`）**：
   - 验证全量水合完成后站点总数、各语言站点计数、单站分享直达、圈子筛选与随机无重复遍历与改造前 100% 一致，零竞态闪烁。

## 4. 严禁触碰的边界与红线
- 严禁破坏 `sites.js` 的 `const webshowSites = ` 严格 JSON 前缀格式（`live/directory.mjs` 与 `test/library.test.mjs` 均依赖 `JSON.parse` 直接解析该文件！）。
- 严禁删除或放宽 `test/library.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 7 --full
python scripts/library/test_library.py
```
