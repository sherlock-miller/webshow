---
id: 5
slug: editorial-issue2-interactive
title: 第二期主题选刊《课本上没法拖动的那张图》6 件交互作品与矢量题图
status: READY
min_role: R2
branch: task/todo-005-editorial-issue2-interactive
allow:
  - showcase/picks.js
  - showcase/prints.js
  - docs/field-notes.md
verify:
  - node --test test/showcase.test.mjs
---

# 待办 005：第二期主题选刊《课本上没法拖动的那张图》6 件交互作品与矢量题图

## 1. 背景与预期效果
`docs/why.md` 与 GitHub Issue #5 明确提出了第二期编辑选刊的核心命题：**寻找「课本上没法拖动的那张图」**（物理实验、数学几何玩具、信号与算法可视化、可逐步运行原理的交互解释）。本待办为公开编辑选刊（当前 27 张卡片）新增 **6 件经过逐一实测的高质量公开交互作品**（使选刊增至 33 张），并为每件作品精心绘制贴合纸质选刊美学的原创本地 SVG 题图。

## 2. 必读上下文文件
- `docs/why.md`（理解编辑选刊调性与“第一步动手任务”写作标准）
- `showcase/picks.js`（查看现有 27 张卡片的精确字段结构、分类名称与语言标注规范）
- `showcase/prints.js`（查看纯本地 SVG 几何题图的绘制风格、配色与尺寸比例 1.8:1）
- `docs/field-notes.md`（查看逐条实测核验记录表格规范）
- `test/showcase.test.mjs`（查看对 `picks` 的所有硬性断言：唯一 `id`、唯一纯 `https:` 无查询串 URL、必填字段、封面 1.8 宽高比与网络徽章排版）

## 3. 分步详细实施方案
1. **精选并实测 6 件公开 HTTPS 可交互作品**：
   - 可从仓库现有 `showcase/library/sites.js` 中带高信噪比互动探索基础的条目（如 Bartosz Ciechanowski 的机械/光学/声波交互长文、Red Blob Games 的寻路/六边形网格算法交互教程、Seeing Theory 概率统计交互可视化、Nicky Case 的博弈论/神经元交互解释、Falstad 电路/波动模拟或优秀的中文物理/数学交互页）中挑选**尚未出现在 `showcase/picks.js` 中**的 6 个具体交互作品入口！
   - **实测要求**：必须确认 URL 为纯 `https:`、**不含任何 `?query` 查询参数或账密**、与现有 `picks.js` 的 `id` 和 `url` 均不重复，且实测页面无需注册登录即可直接动手操作参数并观察到明确变化。
2. **编写高质感选刊卡片数据（`showcase/picks.js`）**：
   - 严格对齐既有字段结构（`id` [满足 `^[a-z][a-z0-9-]*$`]、`title`、`name`、`author`、`url`、`kind`、`languages`、`checked` [实测日期 `YYYY-MM-DD`]、`intro`、`task` 等，以 `picks.js` 现有字段为准）。
   - `task` 文案必须具体到**一个动作 + 一个可观察反馈**（例如：*“拖动齿轮啮合角滑块，观察压力线方向与齿面接触点轨迹如何变化。”*），杜绝“功能很强大、非常推荐”之类的空话。
3. **绘制 6 幅原创本地 SVG 矢量题图（`showcase/prints.js`）**：
   - 每件新作品在 `prints.js` 中拥有专属矢量插图（如啮合齿轮与受力线、A* 网格波前扩散、条件概率面积圆等），保持暖纸印刷质感，绝不引用外部图片或字体。
4. **登记核验档案（`docs/field-notes.md`）**：
   - 按 `docs/field-notes.md` 既有格式逐条补充这 6 件作品的实测日期、测试环境、具体验证步骤与收录边界声明。

## 4. 严禁触碰的边界与红线
- 严禁修改或删除 `picks.js` 中既有的 27 条作品记录。
- 严禁填入带 `?utm_...` 等查询串的 URL（`test/showcase.test.mjs` 强制要求 `dest.search === ''`）。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 5
node --test test/showcase.test.mjs
```
