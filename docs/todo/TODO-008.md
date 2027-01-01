---
id: 8
slug: quick-recommend-ux
title: 账号版「30 秒一步链接快投（读者代荐极简模式）」交互升级
status: READY
min_role: R2
branch: task/todo-008-quick-recommend-ux
allow:
  - live/public/studio.js
  - live/public/main.css
  - test/live-browser.test.mjs
verify:
  - npm run test:live
---

# 待办 008：账号版「30 秒一步链接快投（读者代荐极简模式）」交互升级

## 1. 背景与预期效果
借鉴 W3Cay“从一个链接开始推荐”的低摩擦体验：当前账号版投稿表单（`live/public/studio.js`）无论是「读者推荐他人网站」还是「原作者自荐」，都一次性平铺展示全部 9+ 个必填项，普通读者想随手分享一个好网页时门槛偏高。

本待办在不削弱后端 `live/works.mjs` 任何安全与字段校验的前提下，为投稿表单增加清晰的**「极简推荐模式（读者推荐）」与「完整自荐模式（本人制作）」智能切换**，让读者 30 秒即可完成一次高质量推荐。

## 2. 必读上下文文件
- `live/public/studio.js`（重点阅读 `create(item)` 投稿表单构建、预览卡片与提交请求逻辑）
- `live/works.mjs`（**只读核对**第 22–36 行 `details(body)` 与 `submit()` 的所有后端必填字段与字数限制契约！）
- `public/choices.js`（**只读核对** `submissionChoices` 合法枚举值）
- `live/public/main.css`（保持纸质选刊 Editorial 输入框边框、按钮对比度与间距规范）
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **对齐后端 `details(body)` 硬契约（`live/works.mjs` 只读，严禁修改后端放水）**：
   - 后端要求必填：`role` (`'reader' | 'author'`)、`url`、`name` (<=60)、`author` (<=40)、`type`、`language`、`device`、`login`、`task` (<=160)、`description` (<=240)、`expected` (<=160)、`consent: true`。
2. **前端双模式渐进表单设计（`live/public/studio.js` + `main.css`）**：
   - 当用户新建投稿且角色选择 **`推荐公开作品`（`role === 'reader'`）** 时，默认呈现清爽的**四项核心快投视图**：
     1. `公开页面地址 (HTTPS)`（输入或失焦时，若下方“署名”未手动填写，可自动从合法 HTTPS URL 提取干净域名如 `jezzamon.com` 作为默认署名候选，供用户随时修改）；
     2. `作品名称`；
     3. `进去先试哪一步？（核心操作）` + `会看到什么变化？（预期结果）`（紧凑并列或紧邻引导，提示写出具体可复核动作）；
     4. `一句话推荐理由` + 公开分享确认勾选框 `consent`。
   - 将 `作品分类`（默认选首项或常用项）、`原站语言`（默认 `'未标注'`）、`适用设备`（默认支持通用/首项）、`登录要求`（默认 `'无需登录'`）及手动修改 `作者署名` 收纳进一个默认折叠但随时可点开的 `<details class="more-fields"><summary>补充分类、语言与设备信息（可选，审核时也会核对）</summary>...</details>` 中！
   - 当用户切换为 **`本人制作（作者自荐）`（`role === 'author'`）** 或编辑已有退回修改稿件时，自动展开完整精细表单，方便原作者准确填写全部元数据。
   - 实时卡片预览区同步响应快投字段更新。
3. **响应式样式与浏览器端到端测试（`main.css` + `test/live-browser.test.mjs`）**：
   - 确保折叠面板与角色切换控件符合纸质选刊美学，在 `320px`–`1440px` 视口无溢出、焦点边框清晰；
   - 在 `test/live-browser.test.mjs` 新增端到端测试：登录普通会员使用「推荐公开作品」快投模式（不展开折叠项，仅填核心四项并勾选确认）成功提交审核 → 另一名审核员在审核台完整看到该投稿并核验通过上架 → 发现页正常展示！同时确保既有全部作者投稿测试 100% 通过。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/works.mjs` 或 `public/choices.js`。
- 严禁删除或修改 `test/live-browser.test.mjs` 中的既有测试用例。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 8
npm run test:live
```
