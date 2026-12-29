# Webshow 大学圈

打开[大学圈](https://sherlock-miller.github.io/webshow/library/#circles)，搜「浙大」「ZJU」或「Muchili」。点学校卡片进入圈内，搜索、主题筛选、收藏筛选、随机换站和连续逛都限于本圈。点「分享圈子」发送整个圈子，点站点旁的「分享」只发这一个站。卡片上的「收录依据」指向作者的公开介绍。

「收藏圈子」会把入口放进本浏览器的「我的圈子」。站点的书签与网站库共用。「朋友」仍然显示互关关系。收藏和收录均不建立关注关系，也不会给作者注册账号。评论跟随站点的完整网址，公开版使用 GitHub Discussions，账号版使用自己的审核流程。

## 第一批 · 2026-12-29

| 学校 | 网站库地址片段 | 站点数 | 可以从这里开始 |
| --- | --- | ---: | --- |
| [浙江大学](https://sherlock-miller.github.io/webshow/library/#circle=zju) | `#circle=zju` | 12 | [Muchili 的课程笔记和个人记录](https://muchili-code.github.io/) |
| [北京大学](https://sherlock-miller.github.io/webshow/library/#circle=pku) | `#circle=pku` | 4 | [Ethan 的旅行和生活随笔](https://hanlife02.com/) |
| [清华大学](https://sherlock-miller.github.io/webshow/library/#circle=thu) | `#circle=thu` | 4 | [机器人研究与摄影](https://zizhuo-wang.github.io/) |
| [上海交通大学](https://sherlock-miller.github.io/webshow/library/#circle=sjtu) | `#circle=sjtu` | 4 | [神经系统模拟器示例](https://hengyezhu.github.io/) |
| [复旦大学](https://sherlock-miller.github.io/webshow/library/#circle=fdu) | `#circle=fdu` | 4 | [统计学习笔记](https://jurrivhleon.github.io/) |
| [南京大学](https://sherlock-miller.github.io/webshow/library/#circle=nju) | `#circle=nju` | 4 | [旅行足迹地图](https://ryppppp.github.io/) |
| [中国科学技术大学](https://sherlock-miller.github.io/webshow/library/#circle=ustc) | `#circle=ustc` | 4 | [从计算数学看三维重建](https://doufb.github.io/) |
| [西安交通大学](https://sherlock-miller.github.io/webshow/library/#circle=xjtu) | `#circle=xjtu` | 4 | [计量经济与金融](https://aeiou0123.github.io/) |
| [哈尔滨工业大学](https://sherlock-miller.github.io/webshow/library/#circle=hit) | `#circle=hit` | 4 | [操作系统项目与技术写作](https://pactheman123.github.io/academic-page/) |

学校下的多个校区共用同一入口，配图是 Webshow 绘制的校园意象。站点依据公开自述或作者公开账号的学校标注归类，未经学校认证，也不保证作者目前仍在读。没有采集学号、班级、证件或联系方式。

### 浙江大学的收录线索

从 [Muchili 的个人介绍](https://github.com/Muchili-code)找到主页。沿[他的友链](https://muchili-code.github.io/link/index.html)收录 [NoughtQ](https://note.noughtq.top/)、[Soleil](https://xw-soleil.github.io/about)、[Bixing](https://bixingwu.com/mymkdocs/)、[LH](https://lh-0124.github.io/LHstudy/)、[鹤翔万里](https://note.tonycrane.cc/) 和 [Aprsev](https://aprsev.github.io/)。Bixing 的旧路径返回 404，经 [Soleil 的友链](https://xw-soleil.github.io/link) 找到迁移后的笔记，并用[作者主页](https://bixingwu.com/)核对。鹤翔万里和 Aprsev 的学校依据分别见 [TonyCrane](https://github.com/TonyCrane) 和 [Aprsev](https://github.com/Aprsev) 的公开档案。

另外 5 站来自延伸阅读。Soleil 的友链指向 [LS](https://rubisco-l.github.io/ls-corner-site/)、[Slowist](https://note.slowist.top/) 和 [Jiepeng](https://note.jiepeng.tech/)，[LH 的友链](https://lh-0124.github.io/LHstudy/link/)指向 [iiiiling](https://iiiiling.github.io/notebook/)，[ZJU CS 资料索引](https://isshikihugh.github.io/zju-cs-asio/)指向 [JaZzyzJ](https://jazzyzj.github.io/)。友链和索引作为延伸入口另列，不计为学生站点。其他友链中，重复作者的入口、缺少学校依据、无法访问或正文缺失的站点未加入本批。

## 创建自己的圈子

1. 在「大学圈」点「创建圈子」，填写圈名，按站名、域名、学校或主题搜索。最多选 24 个站，点已选标题可移除。
2. 保存后可从「我的圈子」重开或编辑。再次点「已收藏圈子」从本机移除。保存在本浏览器的列表不会自动同步到账号。
3. 分享链接包含圈名和站点域名，任何拿到链接的人都可以查看当时的选站并另存。编辑后需要重新分享，移除本机收藏不会撤销已发送的链接。请勿在圈名里填写私人信息。打开旧链接时只展示当前目录中有效的站点。

## 推荐、纠错和复查

- 推荐学校或网站时，点圈内「推荐同学的网站」填写 GitHub 公开提案。只需校名、网址、作者公开说明和推荐看点。审核前不会自动入库。[申请纠错或撤下](https://github.com/sherlock-miller/webshow/issues/new?template=entry.yml)。
- 数据放在 [campuses.js](../showcase/library/campuses.js)，保留固定前缀和严格 JSON。每校一条，使用唯一稳定的 `id`，填写校名、别名、城市和站点。每站保留完整 HTTPS 网址、展示名、主题、主要语言、复核日和原创提示。若学校依据不在入口页，用 `evidence` 记录公开地址。`keywords` 用于搜索，`resources` 可列友链和索引。新增学校可在 [circles.js](../showcase/library/circles.js) 选择配色和建筑图案。
- 先按[网站库规则](library.md)核对域名、拒收名单、HTTPS、robots、禁止索引、跳转和页面内容，再读原站或作者公开介绍确认学校。每站单独从复核日北京时间零点起计 90 天。过期暂停展示，复查通过后只更新对应记录。网站收录不代表交互功能全部实测。
- 批量导出 `sites.js` 不会改写大学圈。保持两份数据域名互斥，撤下时检查两份文件和相关的 `resources`，并按网站库流程更新拒收清单。发布前运行 `python scripts/library/test_library.py` 和 `node --test test/library.test.mjs test/public-circle.test.mjs test/live-browser.test.mjs`，检查公开版及账号版。
