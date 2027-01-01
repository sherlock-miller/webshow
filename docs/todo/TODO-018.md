---
id: 18
slug: live-icp-footer-and-takedown
title: 正式服 ICP 备案号页脚规范展示、撤下指引与外站跳转提示打磨
status: READY
min_role: R2
branch: task/todo-018-live-icp-footer-and-takedown
allow:
  - live/public/index.html
  - live/public/account.js
  - live/public/main.css
  - docs/deployment.md
  - test/live-browser.test.mjs
verify:
  - node --test test/live-browser.test.mjs
---

# 待办 018：正式服 ICP 备案号页脚规范展示、撤下指引与外站跳转提示打磨

## 1. 背景与预期效果
阿里云正式备案域名即将切换上线。目前正式服页脚仅用 `<span id="policy"></span>` 机械输出 `WEBSHOW_FOOTER` 纯文本，存在三处合规与体验缺口：
1. 未按工信部规范将 ICP 备案号呈现为清晰可点击跳转至 `https://beian.miit.gov.cn/` 的规范样式（当 `WEBSHOW_FOOTER` 包含备案号文本时，或配置了规范页脚说明时，应保持暖纸选刊排版且支持一键核验）；
2. 页脚缺少独立的「侵权与撤下指引」快捷入口，原作者或权利人遇到误收录/撤下诉求时不易一眼找到明确的处理步骤与联系渠道；
3. 发现页「打开作者原站」旁缺少清晰克制的“即将前往第三方独立原站，受原站隐私规则约束”轻量提示说明。

## 2. 必读上下文文件
- `live/public/index.html`（第 93–100 行 `<footer>` 结构及 `#open` 外站入口区域）
- `live/public/account.js`（第 188–206 行 `paintUser()` 对 `#policy` 的赋值、`bindAccount()` 对 `#about`/`#contact` 弹窗的绑定）
- `live/public/main.css`（查看 `footer` 样式与窄屏断点）
- `docs/deployment.md`（查看 `WEBSHOW_FOOTER` 与 `WEBSHOW_CONTACT` 环境变量说明）
- `test/live-browser.test.mjs`

## 3. 分步详细实施方案
1. **规范 ICP 备案号页脚渲染（`live/public/account.js` + `live/public/main.css`）**：
   - 在 `paintUser()` 中优化 `#policy` 渲染逻辑：
     - 当 `state.policy` 为空时隐藏 `#policy`（避免空占位破坏间距）；
     - 当 `state.policy` 非空且匹配中国 ICP 备案号格式（如 `/[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]ICP备\d+号(?:-\d+)?/`）时，用 `document.createElement('a')` 将备案号部分渲染为指向 `https://beian.miit.gov.cn/` 的安全外链（`target="_blank" rel="noopener noreferrer"`，文本严格使用 `textContent`，其余非备案号文字保持普通文本节点，**严禁使用 `innerHTML`**）；
     - 不匹配备案号格式时仍原样以 `textContent` 安全展示。
2. **增设「侵权与撤下指引」页脚入口与外站跳转提示（`live/public/index.html` + `live/public/account.js` + `live/public/main.css`）**：
   - 在 `live/public/index.html` 的 `<footer>` 中，在 `#contact` 旁新增 `<button class="link" id="takedown">侵权与撤下</button>`；
   - 在 `live/public/account.js` 的 `bindAccount()` 中绑定 `#takedown` 弹窗：
     - 清晰列出三步自助/人工撤下路径：① 已认领作者可在「我的投稿」一键撤回（立即停止分发）；② 任意登录用户可在作品「…」菜单提交反馈；③ 权利人或未注册作者可直接通过运营联系方式提交原网址与说明，核实后及时下架；并附 `copyBox(state.contact)`。
   - 在 `live/public/index.html` 发现页 `#open` 所在操作区下方补充一行极克制的小字说明（如 `<p class="muted external-note">独立原站内容与隐私规则由原作者独立负责。</p>`），保持 320px–1707px 排版舒展无溢出，不破坏任何既有测试选择器。
3. **同步部署文档与补充浏览器测试（`docs/deployment.md` + `test/live-browser.test.mjs`）**：
   - 在 `docs/deployment.md` 补充 `WEBSHOW_FOOTER` 填写 ICP 备案号示例（如 `京ICP备2027000001号-1`）及自动生成工信部备案查询链接的说明；
   - 在 `test/live-browser.test.mjs` 中新增断言：配置 `WEBSHOW_FOOTER='浙ICP备2027000001号-1'` 时，页脚 `#policy a` 正确指向 `https://beian.miit.gov.cn/` 且含 `rel="noopener noreferrer"`；点击 `#takedown` 弹窗可见且包含联系复制框；同时验证含 `<script>` 的恶意 `WEBSHOW_FOOTER` 被严格作为纯文本转义绝不执行。

## 4. 严禁触碰的边界与红线
- 严禁修改 `live/server.mjs` 的 CSP 响应头，严禁在页面中发起任何主动外部网络请求（备案链接仅在用户主动点击时新标签打开）。
- 严禁使用 `innerHTML` 渲染 `state.policy` 或 `state.contact`。
- 严禁删改 `test/live-browser.test.mjs` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 18
node --test test/live-browser.test.mjs
```
