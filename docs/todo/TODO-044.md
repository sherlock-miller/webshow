---
id: 44
slug: campus-batch3-expansion
title: 大学圈第三批高校个人站核验扩充（新增 15 校达 30 校里程碑）与城市筛选优化
status: READY
min_role: R2
branch: task/todo-044-campus-batch3-expansion
allow:
  - showcase/library/campuses.js
  - showcase/library/circles.js
  - showcase/library/circles.css
  - docs/circles.md
  - test/library.test.mjs
verify:
  - python scripts/library/test_library.py
  - node --test test/library.test.mjs test/public-circle.test.mjs
---

# 待办 044：大学圈第三批高校个人站核验扩充（新增 15 校达 30 校里程碑）与城市筛选优化

## 1. 背景与预期效果
依据总体实施方案 `F5.3`：当前 `showcase/library/campuses.js` 已收录 15 所高校（第一批 9 校 + 第二批 6 校），且 `scripts/library/discover_campuses.py`（待办 6）已就绪。

本待办独立推进大学圈扩张（与 `live/` 后端完全零文件交集，可与 `TODO-036` 并行）：
1. 新增 **15 所**重点高校（使大学圈总量达到 **30 所高校里程碑**），每校实测核验至少 3–4 个真实可达的高校学生/学者个人独立网站（纯 HTTPS、有有效正文、非 `robots.txt` 拒收、与 `showcase/library/sites.js` 及前两批域名 100% 互斥、附公开学校依据 `evidence`）；
2. 在 `showcase/library/circles.js` 与 `circles.css` 中为新增高校补充校园意象配色与图标映射，并增加按「城市」快速筛选高校卡片的轻量芯片条（30 校场景下方便读者一秒定位同城高校）；
3. 同步更新 `docs/circles.md` 第三批核验记录，并在 `test/library.test.mjs` 增加城市筛选与 30 校数据完整性回归断言。

## 2. 必读上下文文件
- `showcase/library/campuses.js`（严格保持 `const webshowCampuses = [...]` 前缀与合法 JSON 格式）
- `showcase/library/circles.js`（校园图标/配色配置及大学圈广场渲染逻辑）
- `showcase/library/circles.css`（大学圈广场样式与暗黑模式变量兼容）
- `showcase/library/sites.js`（只读排重：严禁与现有网站库域名重复）
- `docs/circles.md`（参考第一批、第二批收录与核验记录格式）
- `scripts/library/discover_campuses.py` & `scripts/library/test_library.py`（参考离线校验规则）
- `test/library.test.mjs`

## 3. 分步详细实施方案
1. **线索核验与扩充至 30 校（`showcase/library/campuses.js`）**：
   - 可参考 `scripts/library/discover_campuses.py` 线索或公开检索，挑选 15 所尚未收录的中国高校（如：`scu` 四川大学、`nku` 南开大学、`tju` 天津大学、`bnu` 北京师范大学、`tongji` 同济大学、`xmu` 厦门大学、`sdu` 山东大学、`csu` 中南大学、`jlu` 吉林大学、`dlut` 大连理工大学、`nwpu` 西北工业大学、`bit` 北京理工大学、`ecnu` 华东师范大学、`ruc` 中国人民大学、`scut` 华南理工大学等）；
   - 每校使用唯一稳定小写 `id`，填写 `name`、`aliases`、`city`、`sites`（每校 3–4 站）：
     - 每站必须经实际 HTTPS 访问核验：状态 200、有效正文非空模板、`robots.txt` 未拒收、不与 `sites.js` 及已有 15 校域名重复；
     - 每站填齐 `url`、`title`、`topic`、`lang`、`checked`（核验当日 `YYYY-MM-DD`）、原创中文 `note`（一句话说明进去先看什么）；若入口页未直写校名，必须填写 `evidence`（作者公开 GitHub 档案或 About 页 URL）。
2. **新增高校配色图标与「按城市筛选」交互（`showcase/library/circles.js` & `showcase/library/circles.css`）**：
   - 在 `circles.js` 中为新增的 15 所高校补充配色与校园意象图案，确保每张学校卡在白天与夜间主题下对比度 `>= 4.5:1`；
   - 在大学圈广场顶部搜索框下方增加轻量的「城市筛选」芯片行（`全部城市` + 按高校数排序的城市列表，如北京、上海、杭州、武汉、南京、成都、广州等），支持与关键词搜索叠加过滤，320px–1707px 零横向溢出。
3. **更新文档与回归测试（`docs/circles.md` & `test/library.test.mjs`）**：
   - 在 `docs/circles.md` 追加「第三批」汇总表与核验线索说明；
   - 在 `test/library.test.mjs` 新增断言：校验 `campuses.js` 合法且不少于 30 校、与 `sites.js` 域名零重复、大学圈广场支持按城市芯片筛选高校且 320px 窄屏无横向溢出。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/library/sites.js` 或其他 `allow` 列表以外的文件（四方静态文件清单锁死，严禁在 `showcase/library/` 新增文件）。
- 严禁编造未实测可访问的网址或采集学号、班级、邮箱、联系方式等私人信息。
- 严禁删除或放宽 `test/library.test.mjs` 或 `scripts/library/test_library.py` 既有断言。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 44
python scripts/library/test_library.py
node --test test/library.test.mjs test/public-circle.test.mjs
```
