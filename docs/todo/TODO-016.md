---
id: 16
slug: editorial-issue-archive
title: 选刊期号归档系统（Vol.01 / Vol.02）卷首语与 #issue= 单期分享视图
status: PLANNED
min_role: R2
branch: task/todo-016-editorial-issue-archive
allow:
  - showcase/picks.js
  - showcase/app.js
  - showcase/style.css
  - showcase/index.html
  - test/showcase.test.mjs
verify:
  - node --test test/showcase.test.mjs
---

# 待办 016：选刊「期号归档系统（`Vol.01 / Vol.02`）」卷首语与 `#issue=` 单期分享视图

## 1. 背景与预期效果
> **前置依赖**：待办 15（动态规范分享基址，共用 `showcase/app.js`）合入 `main` 后，由 `R1` 将本单状态翻转为 `READY`。

待办 5 已将第二期主题选刊《课本上没法拖动的那张图》6 件作品写入 `showcase/picks.js`，但目前公开选刊把所有作品平铺在单一列表中，读者无法按期号浏览、也无法阅读每期编辑卷首语或分享某一期的独立链接。

本待办按总体实施方案 2.4 节，零新增静态文件实现纸质选刊的期号归档系统：
1. 在 `showcase/picks.js` 顶部定义 `editorialIssues` 期号元数据（`vol-01` 创刊号、`vol-02` 第二期），并为各条目补齐 `issue` 字段（未标注默认归入 `vol-01`）；
2. 在选刊页支持切换「全部期号 / Vol.01 / Vol.02」，选中单期时在纸质版头下方克制展示该期标题、出刊日期与卷首语；
3. 支持 `#issue=vol-02`（以及 `#work-<id>&issue=vol-02`）哈希直达与刷新恢复，同时完全兼容旧的 `#work-<id>` 分享链接。

## 2. 必读上下文文件
- `showcase/picks.js`（查看现有 24 件作品列表，确认创刊号与第二期 6 件作品的 `id`）
- `showcase/app.js`（查看 `filter()`、`address()`、`openShared()`、`requested()`）
- `showcase/index.html`（注意严禁破坏 `<!--webshow:...-->` 显式插槽注释与 CSP 头！）
- `showcase/style.css`
- `test/showcase.test.mjs`（查看现有选刊结构校验与浏览器断言）

## 3. 分步详细实施方案
1. **定义期号元数据与条目标注（`showcase/picks.js`）**：
   - 在 `showcase/picks.js` 顶部声明 `const editorialIssues = [...]`：
     - `{ id: 'vol-01', code: 'Vol.01', title: '创刊号 · 亲手试一试', published: '2026-12-28', lead: '把太阳系、傅里叶波和系鞋带做成可以亲手摆弄的网页——点开任何一张卡片，都是作者的原站。' }`
     - `{ id: 'vol-02', code: 'Vol.02', title: '第二期 · 课本上没法拖动的那张图', published: '2027-01-01', lead: '有些概念在黑板上永远是静止的，但在网页里拖一下滑块就能看见规律自己长出来。' }`
   - 为第二期新增的 6 件作品标注 `issue: 'vol-02'`，其余作品标注 `issue: 'vol-01'`（同时代码侧对缺失 `issue` 的条目默认按 `'vol-01'` 处理，确保向下兼容）。
   - 注意：`live/directory.mjs` 通过 `runInNewContext(read('picks.js') + '\npicks', ...)` 读取 `picks`，在 `picks.js` 顶部增加 `const editorialIssues = ...` 完全兼容且零影响。
2. **实现期号切换、卷首语展示与 `#issue=` 状态同步（`showcase/index.html` + `showcase/app.js` + `showcase/style.css`）**：
   - 在 `showcase/index.html` 的 `#index` 头部（`.index-title` 内或紧邻 `#filters`）新增语义化期号选择器 `<select id="issue" aria-label="按期号筛选">`（或在 `#index` 上方增设简洁的期号切换条）以及卷首语容器 `<p id="issueLead" class="issue-lead" hidden></p>`；
   - **绝对不可改动或移动** `showcase/index.html` 中的 `<!--webshow:public-comments-start-->`、`<!--webshow:live-head-slot-->`、`<!--webshow:public-friends-start-->` 等插槽注释！
   - 在 `showcase/app.js` 中：
     - `filter()` 增加期号过滤条件（当选中某一期号时仅保留对应 `issue` 的在架作品，与主题、网络、语言筛选取交集）；
     - 选中具体期号时显示 `#issueLead`（展示 `Vol.02 · 第二期 · 课本上没法拖动的那张图` 与 `lead` 文案），选「全部期号」时隐藏；
     - `address()` 与 `openShared()` 支持读写 `issue=<id>` 参数（忽略非法期号 ID，不报错）；若打开 `#work-<id>` 时未带 `issue`，自动切到「全部期号」以保证旧分享链接 100% 直达目标卡片。
   - 在 `showcase/style.css` 中沿用暖纸衬线视觉，确保 320px–1707px 全视口无横向溢出、单行标签不撑破卡片。
3. **补充自动化回归测试（`test/showcase.test.mjs`）**：
   - 断言 `editorialIssues` 期号唯一且每条 `pick` 的 `issue` 均指向合法期号；
   - 浏览器测试：打开 `#issue=vol-02` 断言卷首语可见、仅展示第二期 6 件作品且卡片计数正确；切回全部期号后卷首语隐藏；打开旧链接 `#work-moon` 仍能正常定位。

## 4. 严禁触碰的边界与红线
- 严禁向 `showcase/` 新增任何文件（严格遵守四方静态文件清单锁）。
- 严禁破坏 `showcase/index.html` 的显式插槽注释或引入任何外联资源。
- 严禁删改 `test/showcase.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 16
node --test test/showcase.test.mjs
```
