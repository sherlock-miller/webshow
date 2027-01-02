# 02 · WebShow 总体项目实施方案（架构设计、全量功能规格、数据契约与拆单路线图）

> **版本 v3.2** · `R0` 总体规划。第四阶段优先建设 [WebShow Skill 与自定义推荐流](#phase-4)，第五阶段推进[「刷到即玩」](#phase-5)。两阶段暂不拆解编号待办。
> **核心用途**：
> 1. 为整个项目锁死统一的技术架构、数据库表结构演进与前后端 API 契约，防止不同批次开发各自为政；
> 2. 第四章保留已有功能编号和依赖，第五章确定阶段顺序与验收方向。后续获准拆解时，`R1` 再据此编写实施方案。

---

## 第一章：现状技术诊断与「双模同源 · 动静一体」目标架构

### 1.1 当前基线与初版诊断

[待办看板](../todo/INDEX.md)中 001–044 均已合入 `main`，第一至第三阶段已收官。第四阶段以双版「连续逛」、三档外观、云收藏、个人圈子、同源封面和新站线索箱为基础。以下初版诊断仅供追溯，线上发布状态以部署记录为准。

<details>
<summary>初版立项时的五个工程问题</summary>

经过全仓源码级审计，现有工程拥有极佳的底层基因（Node.js 24 零运行时第三方依赖、`node:sqlite` WAL 同步事务、SSRF 公网 IPv4 子进程隔离探测、时钟回退 `503` 熔断、SHA-256 原子回滚部署与 85 项自动化测试），但必须通过本次实施方案彻底解决以下 **5 个产品与架构断点**：

1. **三套前端并存与脆弱正则耦合**：根目录历史演示版（`public/`）、公开静态版（`showcase/`）、正式账号版（`live/public/`）并存；且 `live/server.mjs` 用正则 `.replace()` 硬改 `showcase/*.html` 注入脚本，极易静默损坏。
2. **正式服与静态目录“三套收藏夹割裂”**：在正式服 `live/` 中，用户对人工审核作品的收藏存在 SQLite `reactions` 表，但点进同服务的 `/showcase/`（选刊）与 `/showcase/library/`（1.35 万站目录与大学圈）时，收藏和自建圈子仍只存在当前浏览器 `localStorage`，且 `live/community.mjs` 限制了 `dir-*` 目录条目只许评论不许云收藏！
3. **静态页分享基址硬编码**：`showcase/app.js` 等硬编码了 `https://sherlock-miller.github.io/webshow/`，在阿里云正式备案域名上线后，用户在正式服点分享仍会跳回 GitHub Pages 地址。
4. **2.36 MB 首屏单包阻塞**：`showcase/library/sites.js`（1.97 MB）+ `network-data.js`（390 KB）全量同步初始化，制约移动端弱网秒开与未来向 5 万–10 万站扩展。
5. **动态审核库与公开静态选刊断层、冷启动漏斗单一**：`live/` 过审作品无法自动脱敏导出至 `showcase/`；缺少期号归档（`Vol.01/02...`）、游客好站线索投递箱、活跃创作者同行邀请码、创作者主页与 Wander 式「站长带路（邻站书单）」以及 75 天临期续期预警。

</details>

### 1.2 目标总体架构图与架构决策（ADR-01 ~ ADR-08）

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                  离线发现、核验与预审管线 (Offline Pipeline)                   │
│   scripts/library/*.py (多源线索 / 高校友链挖掘 / 双线网络探测)               │
│   scripts/review-diff-brief.mjs (版本变更可见文本与控件差异简报)               │
└───────────────────────────────────────┬───────────────────────────────────────┘
                                        │ 静态索引更新 / 复审风险简报
                                        ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                正式服动态核心 (Live Core · 阿里云 ECS 单机底座)                │
│   Node.js 24 原生 HTTP + SQLite (WAL, STRICT) · live/*.mjs                    │
│   • 身份与裂变邀请 (auth/github)    • 分层投稿与双通道认领 (works/probe)       │
│   • 目录统一映射与云收藏 (directory) • 个人圈子与站长邻站书单 (collections)    │
│   • 交叉审核台与临期续期预警 (review)• 每日在线热备与异机拉取 (admin/deploy)   │
└───────────────────┬────────────────────────────────────────┬──────────────────┘
                    │ 1. 同源运行时桥接 (/api/*)               │ 2. 单向脱敏出版导出
                    │    live/public/directory.js            │    scripts/export-showcase-picks.mjs
                    ▼                                        ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│               共享前端 · 首页连续逛 / 三档外观 / 选刊 / 网站库                │
│   • 显式 HTML 注释/属性插槽（零正则硬改）  • 动态规范分享基址解析              │
│   • 首屏高优种子起播 + 空闲时间切片渐进水合 • 320px–1707px 零溢出与零外联 CSP   │
└───────────────────┬────────────────────────────────────────┬──────────────────┘
                    ▼                                        ▼
   [形态 B：正式备案域名全功能社区]            [形态 A：全球免费静态边缘站 (95% 流量)]
    https://<正式备案域名> (Caddy)              GitHub Pages / Cloudflare CDN (¥0)
 (云同步收藏与圈子 / 快投认领 / 站长书单 / 朋友) (免登录秒开 / 选刊期号 / 连续逛 / giscus)
```

- **ADR-01（冻结根目录 Demo v1）**：根目录 `server.mjs`、`public/*`（除共享枚举 `public/choices.js` 外）、`Webshow.html` 全面冻结新业务开发，仅保持既有构建回归测试绿灯。
- **ADR-02（显式 HTML 插槽与动态规范基址）**：`showcase/*.html` 采用成对注释插槽供 `live/server.mjs` 强校验转换（缺插槽启动即抛错，杜绝静默失效）；分享链接优先读取页面注入的规范基址或同源路径，未注入时回退公开静态永久地址。
- **ADR-03（复用 `dir-<hash>` 外键体系实现全站统一云收藏）**：
  - 复用 `live/directory.mjs` 既有的 `directoryWork(db, id, create)` 与 `mergeDirectory(db, work)` 架构精髓！
  - 允许登录用户对 `dir-<hash>`（涵盖全部 13,515+ 网站库、大学圈及尚未单独入库 `works` 的公开选刊条目）执行 `save`（收藏）操作：首次收藏时按需在 `works` 表创建轻量目录映射行（`url = '/#comments/' + id`），并在该站点日后通过正式作品审核时，由升级版 `mergeDirectory()` 自动将 `reactions`（收藏记录，采用 `INSERT OR IGNORE` 合并后清理旧键）连同评论一并无缝迁移至正式作品 ID！**零冗余收藏表、100% 外键强一致！**
- **ADR-04（首屏种子优先 + 时间切片渐进水合）**：保持四方静态目录文件清单稳定，首帧仅同步初始化前 600 条带探索提示种子 + 全部大学圈条目以实现 `< 25ms` 秒开连续逛，后台空闲分批水合全库；遇搜索或深链接自动同步冲刷确保零漏检。
- **ADR-05（只增不毁 Additive SQLite 演进）**：所有新增业务表均仿照 `socialSchema`，在 `live/db.mjs` 打开可写库时通过 `CREATE TABLE IF NOT EXISTS ... STRICT` 幂等补建，保持 `PRAGMA user_version = 1` 备份快照双向兼容，确保运维紧急回退上一版可执行文件时绝不炸库。
- **ADR-06（封面资产本地化同源索引与代码仓解耦协议）**：
  - **严格零外联与防 SVG XSS**：所有原站封面、标志（含原站 SVG Logo）与无头浏览器首屏截图，均由离线管线（`scripts/collect-covers.mjs`，复用既有 `playwright` 零新增 npm 依赖）经 SSRF 公网 IPv4 校验拉取后，在隔离空白沙盒页中光栅化重编码为 **WebP**（`og`/`shot` 统一 `720×400` 严格 `1.8:1`；`logo` 统一 `256×256` 透明底；彻底剥离 EXIF 与潜在脚本），前端仅通过同源 `<img src="...">` 读取，绝不直连外站图片。
  - **索引与资产分层解耦**：
    1. 索引文件遵循与 `network-data.js` 相同的静态纯数据风格：`showcase/covers-data.js`（`coversPicks`）与 `showcase/library/covers-data.js`（`coversLibrary`），以及共享渲染模块 `showcase/covers.js`（`siteCover`）。每条映射为紧凑 4 元组 `[kind, file, bg, captured]`（`kind ∈ {'og','logo','shot'}`，`file` 严格匹配 `/^[a-f0-9]{16}\.webp$/`，为规范化 URL 的 SHA-256 前 16 位）。
    2. **Batch 1（随静态站同源托管，约 20–28 MB）**：选刊 + 大学圈 + 首屏 600 种子直接存于受控目录 `showcase/covers/*.webp`（四方校验锁死该目录只允许 `[a-f0-9]{16}\.webp` 且单图 `<= 120 KiB`），零额外基础设施费用。
    3. **Batch 2（1.35 万全库扩展，不撑爆 Git 历史）**：`coversLibrary` 支持配置同源扩展基址 `extBase`（如 `/media/covers/`），`live/server.mjs` 支持通过环境变量 `WEBSHOW_COVERS_DIR` 将外部磁盘/独立媒体目录只读映射至 `/media/covers/`（或在 Caddy / CDN 层同源反代对象存储），实现全库覆盖同时保持主代码仓库轻量且前端严格满足 `img-src 'self'`。
    4. **正式服动态作品封面**：按 `ADR-05` 将元数据存入 `works.data.cover`（无需升库版本），图片实体存放在 `<dataRoot>/covers/<workId>-r<rev>.webp` 并由 `live/server.mjs` 安全路由 `/media/covers/works/<file>` 同源返回；审核员或已认领作者可一键清除/回退封面以满足版权撤下合规。

### ADR-07 · 首页复用连续逛引擎（F3.4）

两版共用 `showcase/library/stream.js` 的换站、偏好和历史恢复逻辑，沿用 `library.js` 的种子加载与筛选。首页直接显示可交互的首卡，避免先绘制选刊、发现页或目录再切换。禁止复制推荐算法、嵌套网站库页面或等登录请求完成才呈现首卡。账号版保留同源收藏和评论桥接。

| 访问意图 | 目标与恢复规则 |
| :--- | :--- |
| 公开版部署根目录（含 Pages 子路径）或账号版 `/`，无明确目标 | 游客和已登录用户直接看首卡。站标和「连续逛」返回首页。显式进入选刊或发现后，刷新仍留在所选栏目 |
| 选刊与作品 | 保留 `#index`、`#join`、`#issue=…`、`#work-…` 及其筛选参数。账号版 `/showcase/index.html` 仍进选刊，`#discover` 和 `?work=…` 仍进发现或指定作品 |
| 网站库与连续逛 | 网站库地址默认显示列表，保留 `#circles`、`#circle=…`、`#site=…` 及 `#flow=1` 组合链接。分享指定站优先于本地历史，范围内换站不得丢失筛选 |
| 账号业务 | `#saved`、`#comments/…`、`#circle`、`#studio`、审核和管理路由及 `/github/callback` 继续走原有处理与权限检查 |

- 首次加载先判断显式目标，再恢复同标签页、同范围内仍有效的当前站和最近 24 条回看记录，最后才抽新站。已失效目标给出可见说明与可用操作。首页无可用站时提供调整筛选、网站库和选刊入口。
- 换站只更新当前历史项。切栏目、进入限定范围和离开原站须支持浏览器返回。关闭浮层优先于退出连续逛，退出到列表后刷新不能自动弹回连续逛。公开版选刊清空筛选时仍保留明确的选刊地址。
- 首卡沿用 ADR-04 和产品说明书 4.3 的性能目标。测量从访问首页到首次可换站的完整耗时，计入中间导航。首屏和切卡只加载同源资源，第三方请求为零。

### ADR-08 · 全站三档外观（F1.4）

- **保存用户选择，实时计算配色**。同源页面共用 `localStorage` 键 `webshow.appearance`，只保存 `system`、`light` 或 `dark`。缺值或无效值按 `system` 处理。存储不可用时仍允许本页切换。不同域名分别记忆，无需账号、接口或数据库迁移。
- **首屏与实时切换**。首绘前由符合 CSP 的同源脚本读取偏好，`system` 按 `prefers-color-scheme` 求值，无系统信号时用白天。系统改变仅影响跟随模式。同源标签页通过 `storage` 同步，`pageshow` 恢复时重新核对。禁用脚本时用 CSS 媒体查询兜底。
- **界面覆盖**。通过根元素与 CSS 变量统一纸面、正文、弱文本、边框、主按钮、提示和焦点，配套更新 `color-scheme` 与 `theme-color`。覆盖首页、选刊、目录、大学圈、朋友、账号版发现、收藏、投稿、审核、管理及弹窗。切换只更新配色与控件状态，保留当前交互和表单。禁止全页反色、给原站封面加滤镜或改写第三方内容。
- **交付边界**。保留现有严格 CSP、零新增运行时依赖和四方静态清单。若需要新增共享资源，先由 R1 规划清单、打包及同源路由的配套变更，再接入页面。

---

## 第二章：数据库 Schema 演进完整设计（`live/db.mjs` 扩展规范）

所有新增表必须严格启用 SQLite `STRICT` 类型约束与外键级联/触发器清理（账号注销 `state='deleted'` 时自动清理或匿名化个人附属数据）：

### 2.1 创作者主页与会员邀请配额表（`creator_profiles`）
```sql
CREATE TABLE IF NOT EXISTS creator_profiles (
  user INTEGER PRIMARY KEY REFERENCES users,
  bio TEXT NOT NULL DEFAULT '',                  -- 公开展示的已过审简介（<= 160 字）
  pending_bio TEXT,                              -- 待审核的新简介（先审后发，本人与审核员可见）
  bio_updated INTEGER NOT NULL DEFAULT 0,
  campus TEXT NOT NULL DEFAULT '',               -- 可选关联的大学圈校名缩写（如 'zju'，仅展示已核验标签）
  featured_work TEXT REFERENCES works ON DELETE SET NULL, -- 置顶代表作
  invite_quota INTEGER NOT NULL DEFAULT 0        -- 剩余可签发的同行/校友单次邀请码额度
) STRICT;
```
- **配额自动授予规则**：普通会员初始 `invite_quota = 0`；当其名下**首次有自荐作品过审（`kind='author' AND status='active'`）或首次完成原站目录认领（`verified_until > now`）**时，若未曾获赠过基础额度，自动授予 `3` 枚单次有效（7 天过期）的普通会员邀请码签发权；`invites` 表原本已有 `issued_by INTEGER REFERENCES users` 字段，天然支持完整邀请溯源与连带风控管理！

### 2.2 云同步个人圈子与「站长带路 · 邻站书单」表（`collections` & `collection_items`）
同一套表优雅支撑两种核心产品形态：**① 任意会员的「个人主题策展圈（`kind='circle'`，最多 24 站）」**；**② 已认领创作者主页唯一的「站长邻站书单（`kind='neighbours'`，最多 12 站）」**。
```sql
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,                           -- 短随机标识（12 位 base64url）
  owner INTEGER NOT NULL REFERENCES users,
  kind TEXT NOT NULL CHECK(kind IN ('circle','neighbours')),
  title TEXT NOT NULL,                           -- 圈名（<= 40 字）
  intro TEXT NOT NULL DEFAULT '',                -- 策展导语（<= 200 字）
  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK(visibility IN ('private','pending_public','public')), -- 公开展示必须先经审核员审核通过！
  updated INTEGER NOT NULL,
  reviewed INTEGER
) STRICT;
CREATE INDEX IF NOT EXISTS collections_owner ON collections(owner, kind);
CREATE INDEX IF NOT EXISTS collections_public ON collections(visibility, reviewed);

CREATE TABLE IF NOT EXISTS collection_items (
  collection TEXT NOT NULL REFERENCES collections ON DELETE CASCADE,
  pos INTEGER NOT NULL CHECK(pos >= 0 AND pos < 24),
  target_url TEXT NOT NULL,                      -- 标准化的已收录 HTTPS 原站 URL（必须在当前有效目录或 active works 中）
  note TEXT NOT NULL DEFAULT '',                 -- 策展人/站长写的单站一句话私房推荐语（<= 140 字）
  PRIMARY KEY(collection, pos),
  UNIQUE(collection, target_url)
) STRICT;
```
- **安全合规铁律**：
  1. `collection_items.target_url` **只允许添加当前 WebShow 已在架（`active works` 或未过期公开 `directory`）的站点**，严禁用户借圈子夹带未经核验的外部私链！
  2. `visibility = 'private'` 时仅创建者本人在云端跨设备自用（或通过纯静态公开目录参数生成本机分享链接，不含未审自定义文案）；只有经非本人审核员审核通过转为 `'public'` 后，其自定义圈名、导语与单站推荐语才会对其他访客公开展示（100% 符合 ICP 先审后发要求）。

### 2.3 免登录「好站线索投递箱」隔离缓冲表（`nominations`）
```sql
CREATE TABLE IF NOT EXISTS nominations (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,                      -- 经 externalURL() 严格校验清洗的公开 HTTPS 地址
  title TEXT NOT NULL DEFAULT '',                -- 选填站名（<= 60 字）
  pitch TEXT NOT NULL,                           -- 必填：进去先试哪一步 / 推荐看点（<= 200 字）
  campus_hint TEXT NOT NULL DEFAULT '',          -- 选填：若是大学圈同学网站，备注学校线索（<= 40 字）
  submitted_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','promoted','dismissed')),
  handled_by INTEGER REFERENCES users,
  handled_at INTEGER
) STRICT;
CREATE INDEX IF NOT EXISTS nominations_status ON nominations(status, id);
```
- **防滥用设计**：仅允许 `POST /api/nominations` 写入（严格按客户端 IP 限流：`每小时最多 5 条`，全表 `status='pending'` 未处理上限 `500` 条防塞爆磁盘），**没有任何面向游客或普通会员的读取接口**，彻底杜绝被用作暗链留言板；审核员在审核台看到线索后，可点「采纳并补全为待审作品」或「忽略」。

### 2.4 选刊期号（Editorial Issues）数据规范
- **静态端（`showcase/picks.js` + `showcase/issues.js` 或内置于 `picks.js`）**：
  为避免无谓增加四方静态目录文件数，直接在 `showcase/picks.js` 顶部同时定义 `const editorialIssues = [{ id: 'vol-01', title: '创刊号 · 亲手试一试', published: '2026-12-28', lead: '...' }, { id: 'vol-02', title: '第二期 · 课本上没法拖动的那张图', ... }]`，并为每条 `pick` 增加可选字段 `issue: 'vol-01'`（未标注默认归入 `'vol-01'`），零新增静态文件即可支持按期号切换、归档与 `#issue=vol-02` 独立分享！
- **动态端（`live/`）**：`works.data` JSON 对象支持可选字段 `issue`（由审核员或管理员在编入期号选刊时打标，供 `export-showcase-picks.mjs` 按期号导出）。

### 2.5 网站封面资产索引与动态作品封面数据结构（ADR-06）
- **静态端封面索引（`showcase/covers-data.js` & `showcase/library/covers-data.js`）**：
  ```js
  // showcase/covers-data.js（选刊使用）
  const coversPicks = {
    v: 1,
    base: "covers/",
    extBase: "",
    items: {
      // key 为规范化原站 https URL；值元组：[kind, file, bg, captured]
      // kind: "og" | "logo" | "shot"；file: "<sha256前16位>.webp"；bg: "#rrggbb"；captured: "YYYY-MM-DD"
      "https://example.com/": ["og", "a1b2c3d4e5f67890.webp", "#f5f2ea", "2027-01-01"]
    }
  }
  // showcase/library/covers-data.js（网站库、大学圈、连续逛使用）
  const coversLibrary = { v: 1, base: "../covers/", extBase: "", items: {} }
  ```
  - 索引中可为扩展批次条目使用 5 元组 `[kind, file, bg, captured, 1]`（第 5 位 `1` 表示该文件位于 `extBase` 扩展目录而非仓库内 `base` 目录），前端在 `extBase` 未配置时自动跳过并优雅降级，确保 GitHub Pages 与正式服双端零 404！
- **动态端（`live/` `works.data.cover`）**：
  ```json
  {
    "cover": {
      "kind": "og",
      "file": "550e8400-e29b-41d4-a716-446655440000-r1.webp",
      "bg": "#f5f2ea",
      "captured": "2027-01-01"
    }
  }
  ```
  - `works.data.cover` 为可选字段；若为 `null` 或缺失，前端直接回退到原有 CSS 海报。审核员或已认领作者可通过 `POST /api/works/:id/cover/clear` 立即清除该字段并删除 `<dataRoot>/covers/<file>`。

---

## 第三章：服务端新增与升级 API 契约总表（`live/api.mjs`）

所有写接口（`POST`）一律继承现有 `Origin === origin`、`X-Webshow: 1`、`Sec-Fetch-Site: same-origin`、`readJSON`（`<= 16 KiB`）及登录态 `X-Webshow-Csrf` 强制校验：

| 接口路径 | 方法 | 最低角色 | 限流策略 | 请求体 / 参数契约 | 返回值与核心业务逻辑 |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `/api/works/:id/save` | `POST` | `member` | 常规写限流 | `{ on: boolean }` | **升级**：支持 `dir-<hash>` 目录与选刊条目云收藏；`mergeDirectory` 同步迁移 `reactions` |
| `/api/saves/import` | `POST` | `member` | `6次 / 10分钟` | `{ urls: string[] }` (上限 200 条) | 将本机浏览器 `localStorage` 收藏的合法在架原站 URL 批量映射为正式 `work.id` 或 `dir-<hash>` 合并入云端收藏 |
| `/api/nominations` | `POST` | `guest` (免登录) | **`5次 / 小时 / IP`** | `{ url, title?, pitch, campusHint? }` | 校验 `externalURL`、排除已收录 `works` 后写入 `nominations` 隔离池，返回 `{ ok: true }` |
| `/api/review/nominations/:id` | `POST` | `reviewer` | 常规写限流 | `{ action: 'dismiss' \| 'promote', ...workDetails }` | 审核员忽略线索，或补全核验任务转化为正式作品草稿/待复审项 |
| `/api/users/:name` | `GET` | `guest` | 常规读限流 | URL 路径用户名 | 返回公开创作者主页：用户名、已绑定 GitHub、已过审 `bio`、在架自荐/已认领作品列表、已过审公开圈子及「站长邻站书单」 |
| `/api/profile` | `POST` | `member` | `10次 / 10分钟` | `{ bio, campus?, featuredWork? }` | 更新本人代表作；若 `bio` 有非空变更则写入 `pending_bio` 进入审核队列（清空简介可立即生效） |
| `/api/invites/member` | `POST` | `member` (有配额) | `5次 / 小时` | `{}` | 扣减 `creator_profiles.invite_quota` 1 点，调用 `issueInvite(db, 'member', user.id)` 签发 7 天单次会员邀请码 |
| `/api/collections` | `GET` | `guest` / `member` | 常规读限流 | `?mine=1` 或 `?id=<id>` 或 `?public=1` | 查本人全部圈子、单个已公开圈子详情或精选公开圈子广场列表 |
| `/api/collections` | `POST` | `member` | `20次 / 10分钟` | `{ id?, kind, title, intro, items: [{url, note}], requestPublic: boolean }` | 创建/更新个人主题圈子（上限 20 个圈子，每圈 <=24 站）或站长邻站书单（需至少 1 件已认领在架作品，<=12 站）；申公则置 `pending_public` |
| `/api/collections/:id/delete` | `POST` | `member` | 常规写限流 | `{}` | 仅限创建者本人或管理员删除指定圈子 |
| `/api/review/collections/:id` | `POST` | `reviewer` | 常规写限流 | `{ decision: 'approve' \| 'reject', reason? }` | 非本人审核员审核公开圈子/站长书单或创作者简介（`POST /api/review/profiles/:userId`） |
| `/api/works/:id/renew` | `POST` | 已认领 `author` | `10次 / 小时` | `{ note }` | 距到期不足 21 天时，已认领作者确认原站核心任务未变并提交快速续期复核请求，高亮进入审核台临期队列 |
| `/api/works/:id/cover/clear` | `POST` | `reviewer` 或已认领 `author` | 常规写限流 | `{ reason? }` | 清除指定作品的 `works.data.cover` 并删除 `<dataRoot>/covers/<file>`，立即回退至本地矢量海报并写入 `history`/`events` 留痕 |
| `/media/covers/*` | `GET` / `HEAD` | `guest` | 静态只读 | 仅限白名单 `.webp` 文件名 | 同源返回 `<dataRoot>/covers/<file>`（正式服作品封面）或 `WEBSHOW_COVERS_DIR/<file>`（全库扩展封面），强校验无路径穿越、`Content-Type: image/webp`、`nosniff` |

---

## 第四章：既有功能清单（`E1`–`E11`，35 项）

> **阅读说明** · 编号表示功能归属，实施顺序见第五章。第四阶段的跨模块规划见 [5.2](#phase-4)，暂不增加功能号。E10 保留原编号，顺延至第五阶段。待办状态以[看板](../todo/INDEX.md)为准。

---

### 史诗 E1：双模架构收敛与跨端无缝桥接（Architecture Convergence）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F1.1** | 在途目录启动加速与评论免重载分支收口 | `R1` | `showcase/comments.js`, `community.js`, `library/library.js` 等 | **已建 [`TODO-001`](../todo/TODO-001.md)** | 验证同源父窗口传参安全与 90 天过期一致性后合入 `main` |
| **F1.2** | 显式 HTML 插槽协议取代 `live/server.mjs` 正则替换 | `R1` | `live/server.mjs`, `showcase/index.html`, `showcase/library/index.html`, `live/public/directory.js` | **已建 [`TODO-002`](../todo/TODO-002.md)**（依赖 F1.1） | 成对注释锚点转换，缺失锚点启动即抛错，零静默失效 |
| **F1.3** | 动态规范分享基址适配（消除硬编码 GitHub Pages 链接） | `R2` | `showcase/app.js`, `showcase/library/library.js`, `showcase/library/circles.js`, `live/public/directory.js` | **已建 [`TODO-015`](../todo/TODO-015.md)**（依赖 F1.2） | 静态环境保持 `sherlock-miller.github.io` 分享链接；在正式服 `/showcase/*` 下通过 `directory.js` 注入的同源基址生成正式服分享链接，附双环境测试 |
| **F1.4** | 全站外观切换与偏好记忆 | `R1` | 两版 HTML 入口、共享外观逻辑、页面样式及浏览器测试 | 已合入（025、028–032、联合验收 035，依赖 F1.2） | 按 ADR-08 验收白天、夜间、跟随系统及首绘、跨页和状态保持 |

---

### 史诗 E2：纸质选刊期号化与动静同源出版（Paper Editorial & Issues）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F2.1** | 第二期主题选刊《课本上没法拖动的那张图》首批 6 件作品与矢量题图 | `R2` | `showcase/picks.js`, `showcase/prints.js`, `docs/field-notes.md` | **已建 [`TODO-005`](../todo/TODO-005.md)** | 6 件实测纯 HTTPS 无查询串交互作品 + 本地原创 SVG 题图 + 核验表 |
| **F2.2** | 选刊「期号归档系统（`Vol.01 / Vol.02...`）」与单期分享视图 | `R2` | `showcase/picks.js`, `showcase/app.js`, `showcase/style.css`, `showcase/index.html`, `test/showcase.test.mjs` | **已建 [`TODO-016`](../todo/TODO-016.md)**（依赖 F1.2, F2.1） | 支持切换「全部选刊 / Vol.01 创刊号 / Vol.02 数理交互特辑」，展示单期卷首语，支持 `#issue=vol-02` 锚点直达与 320px 无溢出 |
| **F2.3** | `live` 正式库到 `showcase` 公开选刊的只读脱敏导出器 | `R2` | `scripts/export-showcase-picks.mjs`, `test/export-showcase.test.mjs` | **已建 [`TODO-010`](../todo/TODO-010.md)** | `{ readOnly: true }` 读取有效在架外站，严格白名单投影剥离一切账号与统计隐私 |

---

### 史诗 E3：连续逛沉浸流与万站检索秒开引擎（Flow & Sharded Directory）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F3.1** | 连续逛移动端原站往返历史栈恢复与窄屏防误触加固 | `R2` | `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | **已建 [`TODO-004`](../todo/TODO-004.md)** | `sessionStorage` 持久化最近 24 条 `trail` 回看栈，处理 `pageshow` `bfcache`，长文本内部滚动不误触换卡 |
| **F3.2** | 网站库「首屏 600 种子秒开 + 后台空闲时间切片水合」 | `R1` | `showcase/library/library.js`, `showcase/library/stream.js`, `scripts/library/export_sites.py`, `test/library.test.mjs` | **已建 [`TODO-007`](../todo/TODO-007.md)**（依赖 F1.1, F3.1） | 首屏同步阻塞 < 25ms，搜索或切换筛选时自动冲刷剩余分批保证计数 100% 精确 |
| **F3.3** | 连续逛首次冷启动「3 站微引导条」与键盘/手势快捷键速查面板 | `R2` | `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | **已建 [`TODO-017`](../todo/TODO-017.md)**（依赖 F3.2） | 新访客首次进入 `#flow=1` 以极克制的纸质角标提示“上滑换站 · 点进原站试一步”，刷满 3 站温和提示收藏或调语言偏好，绝不弹窗遮挡 |
| **F3.4** | 公开版与账号版首页默认连续逛 | `R1` | `showcase/index.html`、`showcase/app.js`、`showcase/library/`、`live/public/` 入口及浏览器测试 | 已合入（026–027、033–035，依赖 F3.1–F3.3、F4.3、F11.4） | 按 ADR-07 验收零点击首卡、一级导航、深链接与返回恢复 |

---

### 史诗 E4：跨端统一云收藏与零锁定书签导出（Unified Bookmarks & Zero Lock-in）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F4.1** | 收藏夹标准浏览器书签 HTML（Netscape 格式）与 JSON 双导出 | `R2` | `showcase/library/library.js`, `live/public/discovery.js`, `test/library.test.mjs` | **已建 [`TODO-012`](../todo/TODO-012.md)**（依赖 F3.2） | 严格 HTML 实体转义防存储型 XSS，可直接导入 Chrome/Edge/Firefox/Safari |
| **F4.2** | 后端支持 `dir-*` 目录/选刊云收藏及作品转正自动迁移（ADR-03） | `R1` | `live/community.mjs`, `live/directory.mjs`, `live/api.mjs`, `test/live-circle.test.mjs` | **已建 [`TODO-013`](../todo/TODO-013.md)** | 开放 `dir-*` 的 `save` 操作，`mergeDirectory()` 无缝迁移 `reactions`；新增 `POST /api/saves/import` 批量导入校验 |
| **F4.3** | 正式服前端跨视图统一收藏夹与「一键同步本机浏览器收藏」交互 | `R1` | `live/public/directory.js`, `live/public/discovery.js`, `live/public/main.css`, `test/live-browser.test.mjs` | **已建 [`TODO-014`](../todo/TODO-014.md)**（依赖 F1.2, F4.2） | 登录用户在 `/showcase/*` 点收藏直接双向同步云端账号，并在「收藏」页统一展示正式作品与目录收藏、提示合并本机游客收藏 |

---

### 史诗 E5：大学圈扩张与离线友链线索管线（Campus Webrings）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F5.1** | 大学圈第二批 6 所重点高校个人站实测扩充（达 15 校） | `R2` | `showcase/library/campuses.js`, `showcase/library/circles.js`, `docs/circles.md` | **已建 [`TODO-003`](../todo/TODO-003.md)** | 每站真实 HTTPS 核实、附公开学校依据 `evidence`、与 `sites.js` 域名严格互斥 |
| **F5.2** | 离线高校友链图谱半自动线索挖掘器 `discover_campuses.py` | `R2` | `scripts/library/discover_campuses.py`, `scripts/library/test_library.py` | **已建 [`TODO-006`](../todo/TODO-006.md)** | 沿已收录学生站友链页安全抓取未入库独立域名与学校线索，输出至 `.verification/` |
| **F5.3** | 大学圈第三批扩充（迈向 30 所高校里程碑）与校际联合索引优化 | `R2` | `showcase/library/campuses.js`, `showcase/library/circles.js`, `showcase/library/circles.css`, `docs/circles.md` | 已合入（044，依赖 F5.1、F5.2） | 利用 F5.2 挖掘线索经逐站人工/实测核验扩充至 25–30 所高校，增加按城市/学科标签快速定位高校能力 |

---

### 史诗 E6：三级低摩擦投稿漏斗与双通道主权认领（Submission Funnel & Claim）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F6.1** | 账号版「30 秒一步链接快投（读者代荐极简模式）」界面升级 | `R2` | `live/public/studio.js`, `live/public/main.css`, `test/live-browser.test.mjs` | **已建 [`TODO-008`](../todo/TODO-008.md)** | 读者推荐默认仅需核心 4 项，可选元数据折叠智能预设，100% 兼容后端强校验 |
| **F6.2** | 根域名 `/.well-known/webshow.txt` 作者认领双通道与子目录防越权 | `R1` | `live/probe.mjs`, `live/works.mjs`, `live/public/studio.js`, `test/live-boundaries.test.mjs`, `docs/live-guide.md` | **已建 [`TODO-009`](../todo/TODO-009.md)**（依赖 F6.1） | 仅根路径入口允许 `.well-known` 认领，严防 GitHub Pages 等共享域名子目录互相越权认领 |
| **F6.3** | 免登录「好站线索投递箱（`nominations`）」后端隔离池与前端轻量入口 | `R1`/`R2` | 后端 `live/db.mjs`, `live/works.mjs`, `live/api.mjs` (`R1`)；前端 `live/public/discovery.js`, `review.js` (`R2`) | 已合入（036–037） | 严格 IP 限流 `5次/小时`、零公开读取接口防垃圾暗链；审核员在审核台可一键将优质线索转为正式待审稿 |

---

### 史诗 E7：创作者主页、云同步策展圈与「站长带路」互荐图谱（Creator Network & Neighbours）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F7.1** | 创作者资料表（`creator_profiles`）、简介先审后发与创作者裂变邀请配额后端 | `R1` | `live/db.mjs`, `live/community.mjs`, `live/works.mjs`, `live/api.mjs`, `test/live.test.mjs` | 已合入（041） | 首次自荐过审或认领成功自动获 3 枚会员邀请配额；`GET /api/users/:name` 与简介交叉审核闭环 |
| **F7.2** | 云同步个人圈子与「站长邻站书单（`collections`）」后端与先审后发契约 | `R1` | `live/db.mjs`, `live/community.mjs`, `live/api.mjs`, `test/live-circle.test.mjs` | 已合入（042，依赖 F7.1） | 仅允许收录在架有效站点；`neighbours` 仅限已认领作者创建；申请公开必须经非本人审核员批准 |
| **F7.3** | 正式服创作者个人主页 UI、「站长带路」连续逛入口与同行邀请发码面板 | `R2` | `live/public/circle.js`, `live/public/discovery.js`, `live/public/review.js`, `live/public/main.css`, `test/live-browser.test.mjs` | 已合入（043，依赖 F7.2） | 作品卡支持点击作者进入主页、一键顺着站长私房书单逛下一站、创作者自助生成校友/同行邀请码 |

---

### 史诗 E8：活体巡检减负、AI 变更复审简报与 75 天临期续期闭环（Anti-Rot & Review Desk）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F8.1** | 外站版本变更差异对比与防注入复审简报生成器 `review-diff-brief.mjs` | `R2` | `scripts/review-diff-brief.mjs`, `test/review-diff-brief.test.mjs` | **已建 [`TODO-011`](../todo/TODO-011.md)** | 纯本地提取可见文本与交互控件增减风险信号，可选大模型接口带防 Prompt Injection 隔离护栏 |
| **F8.2** | 75 天临期预警队列、作者到期提醒通知与一键申请快速续期工作流 | `R1`/`R2` | `live/checks.mjs`, `live/works.mjs`, `live/api.mjs`, `live/public/review.js`, `live/public/studio.js` | 已合入（038–039） | 距 90 天大限剩余 15 天自动发一次温和站内提醒（不重复骚扰），审核台单列「临期复核」分组防好站无声掉线 |
| **F8.3** | 审核台集成差异简报视图与标准化双项核验快捷批注 | `R2` | `live/public/review.js`, `live/public/main.css`, `test/live-browser.test.mjs` | 已合入（040，依赖 F8.1、F8.2） | 在审核台直观展示巡检摘要变化状态、约定文字命中结果与上次核验步骤对照，单站复审提速至 45 秒内 |

---

### 史诗 E9：阿里云正式备案域名上线、合规加固与运维可观测性（Production Launch & Compliance）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F9.1** | ICP 备案页脚规范展示、侵权撤下说明页与外站跳转安全提示打磨 | `R2` | `live/public/index.html`, `live/public/app.js`, `live/public/main.css`, `docs/deployment.md` | **已建 [`TODO-018`](../todo/TODO-018.md)** | 优雅呈现 `WEBSHOW_FOOTER`（ICP 备案号）与举报/撤下指引，保持纸质选刊页脚排版质感 |
| **F9.2** | `webshow-admin` 运维健康巡检增强（临期积压、待审队列与备份时效告警摘要） | `R1` | `live/admin.mjs`, `scripts/connect.mjs`, `test/live-boundaries.test.mjs` | **已建 [`TODO-019`](../todo/TODO-019.md)** | `webshow-admin status` 输出待审投稿/评论积压数、最近成功快照年龄与巡检异常站点数，方便主理人每日 5 秒巡检 |

---

### 史诗 E10（第五阶段）：「刷到即玩」受控微网页隔离沙箱（Playable Mini-Slice）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F10.1** | 微试玩包静态校验器与跨源无权限沙箱安全协议原型 | `R0`/`R1` | 独立工具脚本 `scripts/verify-playable-slice.mjs` + 专项安全测试 | **第五阶段启动前由 `R0` 专项安全评审** | 强制总包 `<= 300 KB`、零外网请求、独立沙盒 Origin（禁止与主站共享 Cookie/Storage），滑走 100% 释放 WebGL/内存 |
| **F10.2** | 选刊与发现卡片「点击试玩一步 ⇄ 退出归还滑动手势」交互容器 | `R1`/`R2` | `showcase/app.js`, `live/public/discovery.js` 等 | **依赖 F10.1 安全评审通过** | 沿用静态预览或矢量题图，点击才激活单实例沙箱，超 1.5s 未就绪自动无感降级为「打开原站 ↗」 |

### 史诗 E11：原站真实封面/标志优先与无头截图兜底体系（Site Cover & Screenshot Fallback）
| 功能编号 | 功能名称 | 最低权限 | 涉及核心文件范围 | 现存待办映射 / 前置依赖 | 核心实现与验收要求 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **F11.1** | 离线三阶封面采集与无头截图兜底引擎（`collect-covers.mjs`） | `R2` | `scripts/collect-covers.mjs`, `test/collect-covers.test.mjs` | **已建 [`TODO-020`](../todo/TODO-020.md)**（无前置，立即可并行） | 零新增 npm 依赖（复用 `playwright`），实现 `og:image → 高清 logo 栅格化 → 1280×720 首屏截图` 三阶采集、SSRF 公网校验、WebP 重编码、断点续传与本地单元测试 |
| **F11.2** | 四方静态封面契约升级、`showcase/covers.js` 共享渲染器与二进制分发底座 | `R1` | `showcase/covers.js`, `showcase/covers-data.js`, `showcase/library/covers-data.js`, `live/directory.mjs`, `live/server.mjs`, `scripts/package-live.mjs`, `scripts/verify-gate.mjs`, `test/showcase.test.mjs`, `test/library.test.mjs` | **已建 [`TODO-021`](../todo/TODO-021.md)**（待办 13、16、17 后由 `R1` 执行） | 打通 `showcase/covers/*.webp` 四方安全白名单与二进制打包分发；实现 `siteCover` 三形态（大图/纸质品牌卡/截图）渲染与 `onerror` 零裂图降级；预留 `WEBSHOW_COVERS_DIR` 全库解耦挂载 |
| **F11.3** | 公开选刊（`showcase/`）接入原站真实封面与纸质品牌卡展示 | `R2` | `showcase/index.html`, `showcase/app.js`, `showcase/style.css`, `test/showcase.test.mjs` | **已建 [`TODO-022`](../todo/TODO-022.md)**（依赖待办 15、16、21） | 选刊焦点卡与缩略卡优先展示原站封面/品牌卡/截图，`prints.js` 作终极兜底（支持单条 `artMode:'print'` 覆写）；严格保持 `1.8:1` 比例与 320px–1707px 零溢出 |
| **F11.4** | 网站库、连续逛与大学圈（`showcase/library/`）接入真实封面与品牌卡展示 | `R2` | `showcase/library/index.html`, `showcase/library/library.js`, `showcase/library/library.css`, `showcase/library/stream.js`, `showcase/library/stream.css`, `test/library.test.mjs` | **已建 [`TODO-023`](../todo/TODO-023.md)**（依赖待办 15、17、21；与待办 22 零交集可并行） | 聚焦卡与连续逛首屏接入真实封面/品牌卡/截图，列表条目左侧保留清晰图标/品牌徽章，缺图时无缝回退 `localArt()`，浏览期间第三方外联请求严格为 `0` |
| **F11.5** | 正式服作品动态封面存储、`/media/covers/works/` 安全路由、发现页渲染与撤下闭环 | `R1` | `live/works.mjs`, `live/api.mjs`, `live/server.mjs`, `live/admin.mjs`, `live/public/discovery.js`, `live/public/main.css`, `test/live-browser.test.mjs`, `test/live-boundaries.test.mjs` | **已建 [`TODO-024`](../todo/TODO-024.md)**（依赖待办 14、18、19、21） | 支持 `<dataRoot>/covers/` 持久化存储与 `webshow-admin` 绑定/清理，`POST /api/works/:id/cover/clear` 审核/作者撤下闭环，正式服发现页外站卡片接入真实封面/品牌卡 |

---

## 第五章：五阶段路线图与验收原则

<a id="roadmap"></a>

### 5.1 阶段顺序

| 阶段 | 核心目标 | 状态 |
| :--- | :--- | :--- |
| 第一阶段 · 首页与阅读体验 | 双版首页默认连续逛、外观、首屏性能、云收藏和封面渲染 | 已合入 |
| 第二阶段 · 供给与出版 | 选刊归档、快投、双通道认领、游客线索箱和运维工具 | 已合入 |
| 第三阶段 · 创作者互荐网络与智能巡检 | 创作者主页、邻站书单、同行邀请、75 天续期提醒与大学圈扩至 30 校 | 已合入 |
| **第四阶段 · WebShow Skill 与自定义推荐流** | 从一次具体需求生成可预览、可连续逛的推荐流，经用户同意后分享和复用 | **下一阶段，已定方向，未拆单** |
| **第五阶段 ·「刷到即玩」** | 试点作者授权的轻量交互作品、隔离沙箱与高校课程或黑客松联合专题选刊 | **顺延，启动前专项评审** |

先让读者发现值得打开的站点，再为适合试玩的作品增加站内交互。第四阶段可直接利用已有网站和浏览能力，无需等待作者制作试玩包。第五阶段再结合读者兴趣、作者参与意愿和隔离测试结果选择试点作品。

<a id="phase-4"></a>

### 5.2 第四阶段 · WebShow Skill 与自定义推荐流

[产品说明书 4.6](./01-product-strategy.md#webshow-skill)定义读者体验。WebShow 负责推荐流的所有权、顺序、浏览和发布，Skill 将用户授权的 AI 选站结果交给 WebShow。手动创建与 Agent 创建共用同一套权限和可见性规则。

#### 建设顺序

| 顺序 | 目标 | 可观察的结果 |
| :--- | :--- | :--- |
| A · 先做真实预览和自定义流 | 复用 E3 连续逛、E4 收藏和 E11 离线截图 | 不安装 Skill 也能从收藏、手动选站或粘贴网址开始，按编排顺序预览、回看、收藏和出站 |
| B · 接入 WebShow Skill | Agent 经用户授权创建或调整指定的私有流 | 对话返回可直达该流的链接。重复提交不重复建流，撤销授权后不能继续写入 |
| C · 开放分享和社区发现 | 复用 F7.2 的个人策展和非本人审核机制 | 经用户确认并过审后，访客能在广场连续逛或复制为自己的私有版本。撤回后原公开入口失效 |
| D · 接入新站收录与公开流检索 | 复用 F6.3 线索箱和现有审核流程 | Agent 能参考已公开的流、提交未收录站点。重复网址共用核验结果，新站上架后补回原私有流的预留位置 |

#### 架构与数据边界

- **有序浏览**。保留 ADR-07 的首页行为。显式进入推荐流时按流和版本隔离当前站、进度与回看记录，先过滤不可用站点，再按作者编排顺序展示。禁止随机补站。空流、无权访问、链接撤回均给出明确反馈。
- **真实预览**。沿用 E11 的离线采集、安全校验、同源分发与撤下机制，优先为推荐流中的站点生成页面截图。缺图不阻塞其他卡片，封面和 Logo 不计入页面预览覆盖率。浏览和切卡期间第三方请求为零，第四阶段不加载外站 HTML 或试玩脚本。
- **归属与授权**。账号版负责私有数据和写入鉴权，私有内容不进入公开静态包。服务端按用户、目标流和操作校验授权，分别控制创建、编辑和提交线索。Agent 不能将建流授权用于发布或审核。仅接收编排所需的站点与文案，不要求上传聊天记录。
- **收录与分享分开**。保持第 2.2 节的在架站点限制。待核验项只在私有编排中保留顺序和状态，不作为可访问站点写入圈子或公开流。规范化网址、去重并限流后送入线索箱，经过审核上架才能恢复浏览。拒绝或下架时不向访客展示。
- **公开版本**。公开前由用户核对实际展示内容，非本人审核通过后才可进入广场、公开检索和复制。新站补入或文案修改不会直接覆盖已审版本。撤回后同时停止公开访问和 Agent 检索。现有接口与表结构仍按第二、三章约束，新增契约留待后续设计。

#### 阶段验证

用「具身智能」和「有趣的小游戏」分别验证专业探索与休闲浏览。对照同一批网站的文字链接清单，比较首次有效出站所需时间、继续探索第二站的比例与周有效动手出站人数。分开记录截图覆盖率、授权后成功打开推荐流的比例、公开流复用和新增审核负担。保留双版入口、320–1707 px 布局、严格 CSP 和零新增运行时依赖等既有要求。

<a id="phase-5"></a>

### 5.3 第五阶段 ·「刷到即玩」

沿用 E10 的 F10.1 与 F10.2。启动前核实可供试点的作者授权作品，由 `R0` 专项评审隔离方案。先验证总包不超过 300 KB、零外网请求、独立来源与资源释放，再接入卡片。用户主动点击才挂载单个试玩实例，滑走即销毁并归还手势，超过 1.5 秒未就绪或出错时保留预览与「打开原站」。没有试玩内容的站点仍能正常浏览。

### 5.4 双版首页与外观回归基线

后续阶段继续保留 ADR-07 和 ADR-08 的首页入口、导航、外观及状态恢复要求。

| 场景 | 必须观察到的结果 |
| :--- | :--- |
| 首次访问与换站 | 两版从空白浏览器打开首页，零点击即可看到第一站。触屏上滑、滚轮、方向键和显式按钮都可换站。长简介可独立滚动。首卡可交互目标 < 1 秒，单次主线程阻塞 < 30 ms |
| 导航与历史 | 逐项验证 ADR-07 的入口。测试从第二站打开原站再返回、刷新、回看第一站、从搜索结果进入再退出、无结果和失效链接。保留当前卡、范围与列表位置，返回键无循环 |
| 外观与状态 | 分别模拟浅色、深色系统及运行中切换。验证两种手动选择优先、恢复跟随即时生效、刷新首帧无错色闪烁、跨页和跨标签同步、拒绝存储仍可操作。切换时不丢当前卡、收藏状态或未提交的表单 |
| 可读性与回归 | 两种配色检查 320、390、768、1280、1707 px，保证无横向溢出，键盘焦点可见，正文对比度至少 4.5∶1。保留原有选刊和发现页断言，在对应明确入口验证原行为，另增首页断言。不得跳过或放宽原测试 |

### 5.5 `R1` 拆解编写新待办实施方案（`docs/todo/TODO-XXX.md`）的五条黄金铁律
后续获准编写具体待办方案时，`R1` 须遵守以下要求。

1. **先读源码再落笔**：`R1` 必须先亲自打开该功能涉及的目标源码文件核对真实函数名、变量名与行号，把**精确的函数改动位置、边界情况、数据库字段名**直接写进 `TODO-XXX.md` 的「分步详细实施方案」中，不把架构猜测留给 `R2`！
2. **单任务最小白名单（1～4 个文件）**：凡涉及既改 `L0/L1` 后端数据库/接口、又改 `L2` 大量前端 UI 的复合功能（如 `F6.3`、`F7.1~F7.3`、`F8.2~F8.3`），**必须拆分为「后端契约单（`min_role: R1`）」与「前端交互单（`min_role: R2`）」两张独立待办**！
3. **同批次 `READY` 待办白名单正交化**：每次新放入 `docs/todo/INDEX.md` 标为 `READY` 供多个 `R2` 同时认领的待办，尽可能确保它们的 `allow` 文件集合互不重叠；若存在先后依赖，必须在 `INDEX.md` 标为 `BLOCKED (等待待办 X 合入)`，待前置单合入 `main` 后再由 `R1` 翻转为 `READY`！
4. **严格遵守 `_TEMPLATE.md` Frontmatter 机器可读头**：确保 `id`、`slug`、`min_role`、`branch`、`allow`、`verify` 格式 100% 规范，使 `npm run verify:gate -- --role R2 --todo <N>` 能自动加载锁死。
5. **每单必配自动化测试验收项**：任何功能待办必须在 `allow` 中包含对应的 `test/*.test.mjs`（或新增专项测试文件），明确写出必须新增的断言场景，并重申“只增不删既有断言”。
