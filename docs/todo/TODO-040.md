---
id: 40
slug: review-diff-brief-ui
title: 审核台集成变更复审对比摘要视图与标准化双项核验快捷批注
status: PLANNED
min_role: R2
branch: task/todo-040-review-diff-brief-ui
allow:
  - live/public/review.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 040：审核台集成变更复审对比摘要视图与标准化双项核验快捷批注

## 1. 背景与预期效果
前置依赖：**待办 039（`TODO-039`）已合入 `main`**（避免并行修改 `live/public/review.js`）。

依据总体实施方案 `F8.3`：当外站触发 `changed`（页面文字变化）或进入临期复审时，审核员目前需要在弹窗内手动反复输入类似的复核依据，且卡片上缺少集中对照「上次审核核验点 vs 当前巡检状态 vs 离线差异简报命令」的清晰视图。

本待办将单站复审效率提升至 45 秒内：
1. 在 `reviewCard()` 中为 `changed`、`paused` 或临期复审作品渲染结构化的「复审核对对照区」（直观并列展示上次审核时间/依据、约定匹配文字、最近巡检状态及一键复制本地 `scripts/review-diff-brief.mjs` 离线简报核对参考提示）；
2. 在审核通过与退回弹窗中提供「标准化快捷批注模板」（点击芯片自动填入或追加至 `note` 文本框，仍可自由编辑，不绕过两项必选复选框 `content` 与 `functional`）。

## 2. 必读上下文文件
- `live/public/review.js`（`review()`、`reviewCard()`）
- `scripts/review-diff-brief.mjs`（只读确认离线复审简报免责声明与用法）
- `live/public/main.css`
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **复审核对对照区（`live/public/review.js`）**：
   - 在 `reviewCard(item)` 中，当 `item.status !== 'pending'`（即在架或已暂停的复审/变更场景）时，渲染 `<section class="review-compare">`（纯静态结构化 DOM，零外联请求）：
     - 左/上栏「上次人工核验」：展示上次审核时间 `time(item.reviewed)`、最近一条 `审核通过`/`复审通过` 的历史依据（从 `item.history` 查找）以及 `item.task` / `item.expected`；
     - 右/下栏「当前巡检信号」：展示最近巡检时间、`item.result`、`item.assertion || '仅检查可达性'`、`item.changed ? '正文摘要已变更，请重新实测核心操作' : '正文摘要未见变化'`；
     - 底部附一行免责提示：`自动巡检与离线差异简报仅供复核参考，不能替代人工实测核心操作。`
2. **标准化快捷批注芯片（`live/public/review.js`）**：
   - 在 `review(item, approve)` 弹窗的 `note` 文本域上方，增加一行 `role="group"` 的快捷批注芯片（`type="button"`，防止误触提交表单）：
     - **通过模板**：`实测核心操作与预期一致，署名清晰无登录墙`、`复审确认入口可达，核心交互未变`、`正文微调不影响核心试玩体验`；
     - **退回/暂停模板**：`入口无法访问或返回错误，请修复后重投`、`原站新增强制登录/付费墙，不符合公开直达要求`、`核心操作与预期描述不符，请补充具体步骤`；
   - 点击任意芯片后，将模板文字写入（或当框内已有文字时按 `；` 追加到）`note` 文本框并聚焦，方便审核员微调；严禁自动勾选 `content` / `functional` 复选框（必须由审核员手动确认）。
3. **样式与双主题兼容（`live/public/main.css`）**：
   - 为 `.review-compare` 与 `.quick-notes` 补充响应式网格/换行样式：桌面双栏对比、窄屏（320px/390px）单栏堆叠，严格使用现有 CSS 变量，零横向溢出。
4. **补充浏览器测试（`test/live-browser.test.mjs`）**：
   - 审核员打开一条在架/变更作品的审核卡片，断言可见「复审核对对照区」且包含巡检状态与免责提示；
   - 点击「重新核对」打开弹窗，点击快捷批注芯片，断言 `note` 输入框自动填入模板文字且不会误提交表单、也不会自动勾选 `content`/`functional` 复选框；
   - 验证 320px 窄屏与夜间模式无横向溢出。

## 4. 严禁触碰的边界与红线
- 严禁在前端发起任何直接请求外站 URL 的 `fetch`（保持第三方请求严格为 `0`）。
- 严禁自动勾选 `content` 或 `functional` 人工核验复选框。
- 严禁修改 `allow` 列表以外的任何文件或放宽既有测试断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 40
node --test test/live-browser.test.mjs
```
