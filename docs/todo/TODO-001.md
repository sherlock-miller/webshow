---
id: 1
slug: merge-optimize-review
title: 审查并合入在途性能优化分支 optimize/2027-01-review
status: READY
min_role: R1
branch: optimize/2027-01-review
allow:
  - docs/progress.md
  - showcase/comments.js
  - showcase/community.js
  - showcase/library/circles.js
  - showcase/library/library.js
  - test/public-circle.test.mjs
verify:
  - node --test test/public-circle.test.mjs test/library.test.mjs test/showcase.test.mjs
---

# 待办 001：审查并合入在途性能优化分支 `optimize/2027-01-review`

## 1. 背景与预期效果
仓库中已存在待审性能优化分支 `optimize/2027-01-review`（提交 `7e9aa76`），主要解决了两个真实性能痛点：
1. 嵌入的评论弹窗（`community.html`）原先为了查单条站点记录会重复下载完整的 `library/sites.js`（1.97 MB），优化后由已校验过目录的同源父页面传递条目，弹窗内首方请求体积从 `2.01 MB` 降至 `43.8 KB`；
2. 网站库启动阶段不再逐条预构造 `URL` 对象与搜索词元，而是按需构建并在空闲时预热，本地 Chrome 启动长任务从 `~105 ms` 降至 `51–83 ms`。

本待办由 **`R1`（主审合并官）** 按 8 步零信任验收 SOP 完成安全审计与主干合入。

## 2. 必读上下文文件
- 运行 `git show 7e9aa76` 完整阅读涉及的 6 个文件变更：
  `showcase/comments.js`、`showcase/community.js`、`showcase/library/circles.js`、`showcase/library/library.js`、`test/public-circle.test.mjs`、`docs/progress.md`。

## 3. 分步详细实施方案（`R1` 审查与合入要点）
1. **跨源与参数伪造安全核查**：
   - 重点审计 `showcase/community.js` 接收父窗口数据（`postMessage` 或同源引用）时的来源校验逻辑：必须确保**仅接受同源（same-origin）父窗口传递的已核验条目**；直接访问 URL、跨源嵌入或手工构造参数时，依然强制回退校验已发布的公开目录，防止任意外部 URL 被伪造注入评论页。
2. **日期快速解析等价性核查**：
   - 检查 `showcase/library/library.js` 中的日期快速解析逻辑是否与 `Date.parse(date + 'T00:00:00+08:00')` 在 90 天过期边界上 100% 一致。
3. **全量门禁实测与合入**：
   - 检出或合并预览后运行全量门禁与浏览器回归测试；
   - 验证无误后合入 `main`，并在 `main` 上将 `docs/todo/INDEX.md` 中 **待办 1** 状态更新为 `DONE`。

## 4. 严禁触碰的边界与红线
- 若在审查中发现任何安全漏洞或回归失败，严禁强行合入，须在分支上补充修复提交并重跑全量测试后再合入 `main`。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 1 --full
```
