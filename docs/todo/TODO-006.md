---
id: 6
slug: campus-friendlink-miner
title: 离线高校友链图谱半自动线索挖掘脚本（discover_campuses.py）
status: READY
min_role: R2
branch: task/todo-006-campus-friendlink-miner
allow:
  - scripts/library/discover_campuses.py
  - scripts/library/test_library.py
verify:
  - python scripts/library/test_library.py
---

# 待办 006：离线高校友链图谱半自动线索挖掘脚本（`discover_campuses.py`）

## 1. 背景与预期效果
`docs/circles.md` 展示了通过浙江大学 Muchili 的友链顺藤摸瓜发现同校与外校高质量学生个人站的成功经验。手工逐个点开友链效率较低；本待办在 `scripts/library/` 下新增一个**只读离线线索发现工具 `discover_campuses.py`**：从现有 `showcase/library/campuses.js` 已收录的学生站出发，礼貌探测其友链页（如 `/links`、`/link/`、`/friends`、`/about` 或首页上的“友链/Friends”链接），提取尚未入库的独立个人站候选清单输出至 `.verification/` 目录，供后续人工或专项待办核验扩充 30+ 高校圈。

## 2. 必读上下文文件
- `scripts/library/check.py`（重点阅读并复用其 URL 清洗 `clean()`、域名键 `key()`、拒收黑名单 `denied()`、公网 IP/HTTPS 安全抓取与 `robots.txt` 检查能力）
- `scripts/library/candidates.py`（参考现有候选提取与去重风格）
- `scripts/library/test_library.py`（查看现有 Python 离线单元测试结构）
- `showcase/library/campuses.js`

## 3. 分步详细实施方案
1. **编写核心解析与候选提取函数（支持纯离线 HTML 测试）**：
   - 在 `scripts/library/discover_campuses.py` 中将“HTML 解析提取友链与学校线索”解耦为纯函数，如：
     `extract_friend_links(base_url, html, known_keys)`：
     - 识别页面中指向友链子页的同站导航链接（锚文本或路径匹配 `link|links|friend|friends|友链|邻居|伙伴`，最多同站跟进 2 个友链子页）；
     - 提取指向外部独立域名的 `https://` 链接（复用 `check.clean` 与 `check.denied`，过滤社交平台巨头如 `github.com`、`twitter.com`、`x.com`、`zhihu.com`、`bilibili.com`、`weibo.com`、`linkedin.com`、`icp/beian` 备案链接及静态托管官方首页）；
     - 过滤掉 `known_keys`（已存在于 `showcase/library/sites.js` 与 `showcase/library/campuses.js` 中的域名键）；
     - 从链接锚文本及周围简介文本（相邻文本节点 / 卡片容器最多 160 字）提取候选站名称与公开学校关键词提示（如匹配“大学 / University / 学院 / THU / PKU / ZJU / SJTU / USTC”等线索片段，仅作辅助参考）。
2. **编写安全受限的 CLI 批处理入口**：
   - 命令行用法：`python scripts/library/discover_campuses.py <output.jsonl> [--limit 50]`
   - 严格要求输出路径不得位于受跟踪源码目录（建议输出至 `.verification/...`）；
   - 网络请求必须遵守 `robots.txt`、单次超时 `<= 10s`、响应大小上限 `<= 1 MiB`、禁止访问任何私网/保留 IP 地址，不保存原站完整 HTML，仅在输出 JSONL 每行记录 `{"url", "title_hint", "from_campus", "from_site", "school_clue"}`。
3. **在 `scripts/library/test_library.py` 中补充纯离线单元测试**：
   - 使用合成的本地 HTML 字符串测试 `extract_friend_links()`：验证友链子页识别、巨头社交链接过滤、已入库 `known_keys` 去重、非 HTTPS/带敏感查询串剔除及学校线索提取均准确无误（**测试全程严禁发起任何真实外网请求**）。

## 4. 严禁触碰的边界与红线
- 严禁新增 `scripts/library/requirements.txt` 以外的第三方 Python 依赖（仅使用标准库及现有已声明依赖）。
- 脚本严禁直接修改 `showcase/library/campuses.js` 或 `sites.js`。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R2 --todo 6
python scripts/library/test_library.py
```
