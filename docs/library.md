# Webshow 网站库

[打开网站库](https://sherlock-miller.github.io/webshow/library/) · [只看中文](https://sherlock-miller.github.io/webshow/library/#lang=中文) · [互动游戏](https://sherlock-miller.github.io/webshow/library/#topic=互动游戏) · [纠错或撤下](https://github.com/sherlock-miller/webshow/issues/new?template=entry.yml)

网站库适合按兴趣寻找原站。搜索多个词时用空格隔开，例如「Python 算法」。标题直接打开原站，「详情与分享」会在顶部显示站点和来源。随机切换在当前结果中一轮不重复，收藏只存在本浏览器。想先看具体的实测步骤，可以去[编辑选刊](field-notes.md)。

## 大学圈

[大学圈](circles.md)在首批网站库之外增加 44 个个人站，其中中文 17 个、英文 27 个。两份数据合并后共 13,515 个站点。大学圈根据作者公开介绍单独复核，来源码为 `U`。新学校和收录依据在 [campuses.js](../showcase/library/campuses.js) 维护，批量扫描与导出流程只处理原有的 [sites.js](../showcase/library/sites.js)。

## 连续逛

[直接开始](https://sherlock-miller.github.io/webshow/library/#flow=1)，或先搜索、选主题、切换语言和来源，再点「连续逛」。筛选结果和收藏都可以单独逛。手机上滑前进、下滑回看，横屏或文字过长时请在题图上滑动。电脑用滚轮、上下方向键或底部按钮。按 Esc 或点「网站库」返回列表。按钮分享的链接只带站点标识。

每轮按主题抽取，优先展示附有探索提示的条目，降低最近两个主题连续出现的概率。喜欢、收藏和打开原站会提高对应主题的权重，权重有上限。点「不感兴趣」会跳过这个站并减少同主题推荐，可以撤销。关闭「按兴趣推荐」后保留跳过名单，主题不再按偏好加权。原列表的顺序和「随机换一个」不受影响。

收藏、喜欢、跳过名单和偏好开关留在本浏览器。标签页只记最近 160 个浏览过的站和 40 个打开过的站，刷新后按地址恢复当前卡片。清除偏好与浏览记录会保留收藏。切换卡片只预备本地题图，打开原站才访问对应网站。点评论会加载 GitHub 讨论服务。

## 2026-12-28 首批

从 30,512 个实际检查的不同站点中，23,369 个取得可分析的 HTML，最终收录 **13,471 个站点**。其中中文 1,532 个，英文 11,936 个，其他语言 3 个。139 条配有中文探索提示。站点以可注册域名去重，公共后缀表识别出的共享托管子域分别计数。例如两位作者各自的 GitHub Pages 可以同时入库。合并所有共享托管子域后仍有 12,660 个不同注册域。首页选刊不另加到这些数字里。

| 主题 | 站点数 | 主题 | 站点数 |
| --- | ---: | --- | ---: |
| 编程技术 | 4,260 | 独立博客 | 2,234 |
| 人文阅读 | 1,400 | 设计创作 | 1,150 |
| 科学教育 | 981 | 实用工具 | 734 |
| 音乐影像 | 711 | 互动游戏 | 658 |
| 生活随笔 | 501 | 地图旅行 | 361 |
| 硬件工程 | 306 | 个人主页 | 175 |

## 从哪里发现

每条记录只记一个发现来源，可能同时出现在其他目录。只从来源获取线索，展示的标题取自原站，中文提示由 Webshow 另写，图形在本地绘制。未复制其他目录的评语、排名、缩略图或作者资料。收录免费，作者保留原站与内容的全部权利。

| 线索 | 本批收录数 | 发现方式 |
| --- | ---: | --- |
| [W3Cay](https://w3cay.com/zh/topic) | 121 | 公开分类页的原站链接，移除推广参数 |
| [Wander](https://susam.net/wander/) | 865 | 从 Susam 的控制台沿邻居查找，读取公开配置中的推荐项，不执行配置脚本 |
| [中文独立博客](https://github.com/timqian/chinese-independent-blogs) | 902 | 从博客表取主页，单独验证 HTTPS |
| [开往](https://www.travellings.cn/) | 622 | 从[公开成员列表](https://backup.api.travellings.cn/list.json)选取标为 RUN 的条目 |
| [中国独立开发者](https://github.com/1c7/chinese-independent-developer) | 41 | 从标为已上线的项目中选取中文工具和作品 |
| [Show HN](https://news.ycombinator.com/show) | 1,486 | 经 [Algolia 公开检索](https://hn.algolia.com/api)发现 2017 年以来获至少 45 分的项目链接 |
| [1MB Club](https://1mb.club/) | 300 | 轻量站点的公开入口 |
| [Kagi Small Web](https://github.com/kagisearch/smallweb) | 8,420 | 将订阅源映射到站点或博客路径，另查原页面 |
| Awesome 合集 | 714 | 从下列公开资源清单发现互动解释、设计与开发工具 |

[BHSPitMonkey/awesome-explanations](https://github.com/BHSPitMonkey/awesome-explanations) · [WebSims/awesome-websims](https://github.com/WebSims/awesome-websims) · [abdessamadbettal/awesome-free-online-tools](https://github.com/abdessamadbettal/awesome-free-online-tools) · [bartolomej/awesome-web-visualizations](https://github.com/bartolomej/awesome-web-visualizations) · [blob42/awesome-explorables](https://github.com/blob42/awesome-explorables) · [bradtraversy/design-resources-for-developers](https://github.com/bradtraversy/design-resources-for-developers) · [everestpipkin/tools-list](https://github.com/everestpipkin/tools-list) · [goabstract/Awesome-Design-Tools](https://github.com/goabstract/Awesome-Design-Tools) · [terkelg/awesome-creative-coding](https://github.com/terkelg/awesome-creative-coding)

[上游许可声明](../showcase/library/credits.txt)包含 Kagi Search 与 Tim Qian 的 MIT 许可。外站名称、内容、品牌、素材按原权利人的规则使用。

## 能确认什么

- 自动检查记录的是检查日从本次网络环境得到的 HTTPS 响应、页面标题与内容信号。检查 robots.txt、重定向、站点拒收声明和禁止索引标记。排除无效链接、重复标题和正文样本、停放页、部分登录墙、薄内容和明显风险页面。部分脚本型互动站补查过浏览器渲染结果。检查受网络、页面截取、语言和规则误判影响，可能漏收或误收。
- 语言与主题主要从原站标题、简介、标题层级和正文关键词推断。按主题交错展示，不使用第三方榜单排序。未逐站核实作者身份、核心交互、价格、授权、内容安全或各地可用性。请自行判断是否在外站登录、下载或提交资料。
- 每个条目从检查日北京时间零点起满 90 天停止在网站库页面展示。离线静态页依赖浏览器时钟，旧提交和下载副本仍可能保留记录。续期需重新检查。没有定时任务。投稿、会员、人工审核与私有数据库均独立。
- 反馈时只需提供站名或域名和希望采取的操作，请勿公开个人证件或密钥。[申请纠错或撤下](https://github.com/sherlock-miller/webshow/issues/new?template=entry.yml)。站长也可在收录页公开注明「请 Webshow 停止推荐此页」或 “Please remove this page from Webshow”，下次复查时识别，存在延迟。

## 维护

公开数据在 [sites.js](../showcase/library/sites.js)。每行依次是 HTTPS 原网址、原站标题、主题、语言、来源码、定位线索、检查日期、标签和可选提示。定位线索按来源记录分类、推荐控制台、项目编号或仓库名。公开数据不包括网页正文、联系方式、请求日志或本地缓存。

批量检查工具在 [scripts/library](../scripts/library/)。仅维护时使用，Python 3.14 实测。请在项目根目录运行，在单独的 Python 环境中安装依赖。先建一个全新的本地工作目录并保持在 Git 忽略范围内。以下例子使用 PowerShell。

~~~powershell
python -m pip install -r scripts/library/requirements.txt
New-Item -ItemType Directory -Force .verification/review
python scripts/library/scan.py .verification/review/checks.jsonl --limit 20000
python scripts/library/select_sites.py .verification/review/selected.json .verification/review/checks.jsonl
~~~

同一轮重跑 scan.py 会按站点键续跑，新一轮换新的记录文件。检查期间仅访问原站的公开页面，限制响应大小、超时、并发与跳转范围。不要提交本地检查记录，里面包含供筛选使用的短暂正文摘样。新增站点可在第一次扫描时加 `--new .verification/review/new.json`。new.json 是形如 `[["https://example.org/","H","123"]]` 的候选数组，需使用真实来源。也可以用以下命令从允许使用的本地来源快照提取新链接。

~~~powershell
python scripts/library/candidates.py .verification/snapshots .verification/review/new.json
~~~

快照按需提供。W3Cay 使用 `topic-分类名` 或 `topic-分类名-page-页码` 的 HTML 文件，Wander 使用 `wander/名称.js` 与同名 `.url` 文本记录控制台地址。其他来源可放 `blogs-original.csv`、`list.json`、`developer/README*.md`、`show-*.json`（含 hits 的原始检索响应）、`club.html`、`smallweb.txt` 或 `awesome/组织名/仓库名.md`。快照会变化，收录数不固定。

先确认扫描已覆盖整库，检查 selected.json 的增删、主题和风险条目，尤其是域名转手、停服、跳转和脚本型页面。只在确认后替换整库。以下导出会覆盖 sites.js，不能拿部分扫描结果替换完整库。

~~~powershell
python scripts/library/export_sites.py .verification/review/selected.json
python scripts/library/test_library.py
node --test test/library.test.mjs test/showcase.test.mjs
~~~

下架时，把站点键的 SHA-256 十六进制摘要加入 `scripts/library/exclude.txt`，移除对应的提示与渲染记录，运行不带参数的 `python scripts/library/export_sites.py` 从当前库重新导出即可，不需要等待全量复查。不要公开拒收原因和被拒网址。发布只用已检查的 showcase 子树，参见[发布说明](../CONTRIBUTING.md)。
