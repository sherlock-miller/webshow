---
id: 9
slug: wellknown-claim
title: 根域名 .well-known/webshow.txt 作者认领双通道与防越权校验
status: READY
min_role: R1
branch: task/todo-009-wellknown-claim
allow:
  - live/probe.mjs
  - live/checks.mjs
  - live/public/community.js
  - test/live-boundaries.test.mjs
  - docs/live-guide.md
verify:
  - npm run test:live
---

# 待办 009：根域名 `.well-known/webshow.txt` 作者认领双通道与防越权校验

## 1. 背景与预期效果
待办 8 已合入 `main`（`614d7cd`）。本待办涉及 `L0` 外站探测与认领校验，仅限 **`R1`** 执行。

目前作者认领站点要求在待认领入口的同级目录放置 `webshow-verification.txt`。对于独立根域名作者（如 `https://alice.dev/` 或 `https://alice.dev/index.html`），许多现代框架与静态托管更习惯将站点所有权验证文件统一放在 `/.well-known/` 目录下以保持根目录整洁；但对于共享托管子目录（如 `https://school.edu.cn/~bob/` 或 `https://org.github.io/project-a/`），**绝不能混淆根路径与子目录权限**！

本待办实现安全严谨的双通道目录验证：同目录 `webshow-verification.txt` 始终有效；**仅当作品入口本身位于该域名根目录层级时**，额外允许选择 `/.well-known/webshow.txt` 完成验证。

## 2. 必读上下文文件
- `live/probe.mjs`（完整精读 `verificationURL`、`inspectResponse` 与 URL 安全标准化逻辑）
- `live/checks.mjs`（`challenge()` 发放挑战，`verify()` 调度验证及校验授权。只修改这条认领流程，保留常规巡检与调度逻辑。）
- `live/public/community.js`（`askClaim()` 渲染认领弹窗，投稿工作台与作品页共用）
- `live/works.mjs`、`live/public/studio.js`（只读核对作品状态和工作台调用入口）
- `test/live-boundaries.test.mjs`（第 30–75 行外站探测与认领测试）
- `docs/live-guide.md`

## 3. 分步详细实施方案
1. **精确界定根层级入口与导出候选验证地址（`live/probe.mjs`）**：
   - 保留原有 `verificationURL(entryUrl)` 返回同目录 `webshow-verification.txt` 的默认行为以保持 100% 向后兼容；
   - 新增辅助函数 `verificationCandidates(entryUrl)`：
     - 计算 `dirUrl = verificationURL(entryUrl)`；
     - 仅当 `new URL(dirUrl).pathname === '/webshow-verification.txt'`（即待认领页面本身就处于该 Origin 的根路径 `/` 或 `/<顶层单文件名如 index.html>`，而非 `/alice/demo/` 等子目录！）时，返回 `[dirUrl, origin + '/.well-known/webshow.txt']`；
     - **安全铁律**：若待认领入口位于子目录（如 `https://host.edu/alice/app/`，`dirUrl` 为 `https://host.edu/alice/app/webshow-verification.txt`），`verificationCandidates` **只返回 `[dirUrl]`**，严禁包含根域名的 `/.well-known/webshow.txt`（反之亦然：子目录文件绝不能认领根域名页面）！
2. **认领校验与前端指引升级（`live/checks.mjs` + `live/public/community.js`）**：
   - 验证挑战时：先探测同目录 `webshow-verification.txt`；若未命中且该作品属于根层级入口（存在第二个 `.well-known` 候选），或作者显式选择了 `.well-known` 方式，则探测 `/.well-known/webshow.txt`（每次探测均严格遵守现有的**禁止 301/302 跳转、强制 HTTP 200、`text/plain`、`<= 1 KiB`、公网 IPv4 校验**）；
   - 前端在根层级作品认领弹窗中清晰提示：“可将随机内容保存至 `/webshow-verification.txt` 或 `/.well-known/webshow.txt`”，子目录作品则仅提示该子目录下的 `webshow-verification.txt`。
3. **严密的安全边界单元测试（`test/live-boundaries.test.mjs`）**：
   - 断言 `https://example-author.org/` 与 `https://example-author.org/index.html` 可生成两个候选路径且任一精确匹配 `text/plain` 200 即可通过；
   - **越权阻断断言**：断言子目录作品 `https://pages.edu.cn/lab-a/index.html` **仅允许** `/lab-a/webshow-verification.txt`，即使根路径 `/.well-known/webshow.txt` 返回正确 proof 也绝不通过；断言 301/302 跳转、`text/html` 响应一概拒绝；
   - 同步更新 `docs/live-guide.md` 原站目录验证章节说明。

## 4. 严禁触碰的边界与红线
- 严禁放宽 `publicAddress()` 对任何私网/保留网段的封锁，严禁允许 HTTP 重定向通过验证。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R1 --todo 9 --full
```
