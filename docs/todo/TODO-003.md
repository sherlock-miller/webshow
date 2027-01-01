---
id: 3
slug: campus-batch2
title: 大学圈第二批高校个人站线索核验与扩充（新增 6 所高校）
status: READY
min_role: R2
branch: task/todo-003-campus-batch2
allow:
  - showcase/library/campuses.js
  - showcase/library/circles.js
  - docs/circles.md
verify:
  - node --test test/library.test.mjs test/public-circle.test.mjs
---

# 待办 003：大学圈第二批高校个人站线索核验与扩充（新增 6 所高校）

## 1. 背景与预期效果
「大学圈（`#circles`）」目前已收录浙大、北大、清华、上交、复旦、南大、中科大、西交、哈工大 9 所高校共 44 个个人站，是 WebShow 最核心的创作者冷启动阵地。本待办将其扩充第二批 **6 所理工与综合高校**（推荐从华中科技大学 `hust`、北京航空航天大学 `buaa`、东南大学 `seu`、电子科技大学 `uestc`、武汉大学 `whu`、中山大学 `sysu`、同济大学 `tongji`、天津大学 `tju` 中择优核实 6 所，每校至少 3–4 个真实高质量学生/校友个人站）。

## 2. 必读上下文文件
- `docs/circles.md`（理解收录标准、公开学校依据 `evidence` 规则与域名互斥要求）
- `showcase/library/campuses.js`（查看现有 9 所高校的严格 JSON 数据结构）
- `showcase/library/circles.js`（查看校园配色与 SVG 建筑意象图案映射表）
- `test/library.test.mjs`（第 1–70 行：查看针对 `campuses.js` 的全部自动化校验规则！）

## 3. 分步详细实施方案
1. **真实站点核验与去重（核心红线）**：
   - **严禁虚构或猜测任何网址！** 每一个待收录站点必须通过真实 HTTPS 请求核实可正常访问、返回有效正文（课程笔记、科研可视化、技术博客或个人创作页）、遵守 `robots.txt` 且页面无 `noindex` 或拒收声明。
   - **公开学校依据核实**：站点本身自我介绍或作者公开 GitHub 主页明确标注了所属学校；若学校信息不在站点入口首页而在 `/about` 或 `https://github.com/<user>`，必须在条目的 `evidence` 字段填入该公开依据的完整 HTTPS 地址（无查询串与锚点）。
   - **与 `showcase/library/sites.js` 严格域名互斥**：添加前必须先在 `showcase/library/sites.js` 与现有 `campuses.js` 中检索候选域名/路径，**若该站点已存在于 `sites.js` 中则严禁重复写入 `campuses.js`**（`test/library.test.mjs` 会严格校验整库 URL 唯一性！）。
2. **按严格格式写入 `showcase/library/campuses.js`**：
   - 保持文件前缀 `const webshowCampuses = ` + 合法格式化 JSON，文件内严禁出现 `<` 或 `>` 字符。
   - 每校 `id` 为 `2~12` 位纯小写英文字母（`^[a-z]{2,12}$`），包含 `name`、`aliases`（含常用简称与英文缩写便于搜索）、`city`、`sites`（每站含 `url`、`title`、`topic` [须属于 12 大标准主题]、`lang`、`checked` [实测当日 `YYYY-MM-DD`]、`note` [原创一句话看点提示] 及可选 `evidence` / `keywords`）。
3. **补充校园建筑图案与配色（`showcase/library/circles.js`）**：
   - 为新增的 6 个高校 `id` 配置与纸质选刊美学协调的低饱和度印章配色与简洁几何建筑 SVG 意象。
4. **同步更新文档（`docs/circles.md`）**：
   - 在 `docs/circles.md` 中补充第二批新增高校列表、站点数与代表性起始站点说明。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/library/sites.js`（保持两份数据源独立）。
- 严禁采集或写入任何非公开学号、手机、私人邮箱或未公开身份信息。
- 所有 `url` 与 `evidence` 必须为纯净 `https:`，不得带 `?query`、`#hash`、非标端口或账密。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 3
node --test test/library.test.mjs test/public-circle.test.mjs
```
