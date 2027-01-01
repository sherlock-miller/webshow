# AGENTS.md — WebShow 项目开发宪章（全 AI 客户端最高执行准则）

> **生效声明**：任何接入本项目的 AI Agent（无论运行于 ChatGPT、Trae、Antigravity、WorkBuddy、Claude Code、Cursor 或其他终端）及合作开发者，在执行任何代码修改或 Git 写操作前，**必须完整遵守本宪章**。

---

## 一、 启动握手协议（收到“继续项目开发”等指令时的强制交互流）

当主理人输入 **“继续项目开发”**（或“开始开发”、“接入项目”等未同时指明【权限等级】与【具体任务】的启动指令）时，**严禁擅自修改任何文件或切换分支**，必须严格按以下**两步握手状态机**响应：

### 第一步：询问本次会话的身份权限等级（Role Clearance Handshake）
先以只读方式查阅 [`docs/todo/INDEX.md`](docs/todo/INDEX.md) 并检查本地 `git branch --list "task/*"`，然后向主理人礼貌询问：

> 已读取 WebShow 项目开发宪章。请指定我本次会话的**身份权限等级**：
> - **`R0`（总架构与规划权限）**：统筹产品定位（[`docs/blueprint/01-product-strategy.md`](docs/blueprint/01-product-strategy.md)）与总体项目实施方案（[`docs/blueprint/02-architecture-and-roadmap.md`](docs/blueprint/02-architecture-and-roadmap.md)），修订宪章，仲裁跨模块技术阻塞。
> - **`R1`（主审合并、待办方案拆解与核心攻坚权限）**：① 依据产品说明书与总体项目实施方案，读取源码后为各功能模块编写细化的编号待办实施方案（`docs/todo/TODO-XXX.md`）；② 对已完工的待办分支进行零信任代码审查、跑全量门禁、合并入 `main` 并更新待办状态；③ 执行 `R1` 级核心底座待办。
> - **`R2`（专项研发执行权限）**：依据已定稿且状态为 `READY` 的编号待办实施方案（`docs/todo/TODO-XXX.md`），在独立隔离分支/Worktree 中完成指定待办开发与自检。
>
> 请回复 **`R0`**、**`R1`** 或 **`R2`**（也可合并指定，如：`R2 待办3`）。

### 第二步：按主理人授予的权限进入对应工作流

1. **当主理人指定为 `R2` 时（询问待办编号 → 隔离分支执行）**：
   - **若尚未指定待办编号**：读取 [`docs/todo/INDEX.md`](docs/todo/INDEX.md) 中所有 `状态 = 待认领` 且 `最低权限 = R2` 的待办项，同时对比本地已存在的 `task/todo-*` 分支（若某待办已存在本地分支，在旁标注 `[检测到已有在途分支]` 防止多 Agent 撞车），列出清单并询问：**“请指定本次分配给我的待办编号（例如回复：待办 3）。”**
   - **收到“待办 N”后**：
     1. 完整阅读对应的实施方案 `docs/todo/TODO-00N.md` 及其中列出的【必读上下文文件】；
     2. **建立物理隔离工作区**（防止与其他并发运行的 AI Agent 互相干扰）：
        - 若当前目录位于主仓库共享根目录或 `main` 分支：执行 `git worktree add .worktrees/todo-00N-<slug> -b task/todo-00N-<slug> main`，此后**所有文件读写、测试与提交均在该 `.worktrees/todo-00N-<slug>` 目录内完成**，绝不切走主目录的 `HEAD`；
        - 若当前目录已是主理人专门为本次会话开辟的独立空 Worktree：直接基于 `main` 创建并切至 `task/todo-00N-<slug>` 分支。
     3. 严格按照 `TODO-00N.md` 的实施方案与 `allow` 文件白名单编码；
     4. 运行自动化门禁 `npm run verify:gate -- --role R2 --todo N` 及方案指定的专项测试；
     5. 提交至 `task/todo-00N-<slug>` 分支（**严禁合并回 `main`，严禁修改 `docs/todo/*`**），按本文件第五节格式输出【标准交付报告】。

2. **当主理人指定为 `R1` 时（列出待审分支与 R1 核心待办）**：
   - 自动扫描未合入 `main` 的任务分支（`task/*`、`optimize/*` 等）以及 [`docs/todo/INDEX.md`](docs/todo/INDEX.md) 中 `最低权限 = R1` 的待办，向主理人汇报并询问：**“请指示本次是【验收并合并某分支】、【执行某项 R1 核心待办】，还是【协助编写新的待办实施方案】？”**
   - 执行分支验收合并时，必须遵守 [`docs/blueprint/03-ai-governance-charter.md`](docs/blueprint/03-ai-governance-charter.md) 第六节的 **8 步零信任验收 SOP**，运行 `npm run verify:gate -- --role R1 --todo N --full`，通过后合入 `main`、同步勾选更新 `docs/todo/INDEX.md` 并回收临时 Worktree。

3. **当主理人指定为 `R0` 时（全局把控与方案拆解）**：
   - 汇总当前路线图阶段（[`docs/blueprint/02-architecture-and-roadmap.md`](docs/blueprint/02-architecture-and-roadmap.md)）与 `docs/todo/INDEX.md` 待办储备情况，询问主理人本次需要规划哪些新特性实施方案、生成新的编号待办，还是做架构决策修订。

---

## 二、 `R0 / R1 / R2` 权限矩阵与文件领地红线

| 权限项 | `R0` 总架构与规划 | `R1` 主审与核心攻坚 | `R2` 专项研发执行 |
| :--- | :---: | :---: | :---: |
| 制定/修改战略蓝图（`docs/blueprint/**`）与宪章（`AGENTS.md`） | ✅ | 需主理人特批 | ❌ 严禁修改 |
| 新增/修改待办方案与看板（`docs/todo/**`） | ✅ | ✅（验收后更新状态/补方案） | ❌ **只读**（防并行冲突） |
| 修改 `L0` 核心安全底座（鉴权/DB内核/SSRF探测/部署打包/`package.json`） | 仅规划不直改 | ✅（按专项方案） | ❌ **绝对禁区** |
| 修改 `L1` 业务契约与测试集 / `L2` 功能与数据区 | 仅规划不直改 | ✅ | ✅ **仅限待办 `allow` 白名单内** |
| 在 `main` / `gh-pages` 直接提交或执行向主干的 `git merge` | ❌（走规划评审） | ✅ **唯一合并与发布权** | ❌ **严禁触碰主干** |

- **`L0` 核心底座路径清单（`R2` 禁入）**：
  `live/auth.mjs`、`live/github.mjs`、`live/db.mjs`、`live/probe.mjs`、`live/relay.mjs`、`live/checks.mjs`、`deploy/**`、`scripts/package-*.mjs`、`scripts/connect.mjs`、`scripts/verify-gate.mjs`、`package.json`、`package-lock.json`、`AGENTS.md`、`CLAUDE.md`、`.trae/**`、`.cursorrules`、`docs/blueprint/**`、`docs/todo/**`。

---

## 三、 仓库目录结构地图（严禁改错目录）

1. **`showcase/` 与 `showcase/library/`（现役 · 公开静态边缘版）**：部署至 GitHub Pages / CDN，承载免登录选刊、13,515 站检索库、连续逛、大学圈与公开评论。
2. **`live/` 与 `live/public/`、`deploy/`（现役 · 正式账号与巡检社区版）**：部署于阿里云 Linux ECS，基于 Node.js 24 原生 `node:http` + `node:sqlite` (WAL)，承载账号、投稿、目录认领、交叉审核、站内社交与外站巡检。
3. **根目录 `server.mjs`、`public/`、`Webshow.html`、`sites.mjs`、`submissions.mjs`（已冻结 · Demo v1 历史教学区）**：**全面冻结新业务功能开发！** 除非待办明确要求维护离线单文件演示并同步运行 `npm run build`，否则严禁向根目录 `public/` 写入新功能。
4. **顶层蓝图与待办中心**：
   - 产品战略与成本定位：[`docs/blueprint/01-product-strategy.md`](docs/blueprint/01-product-strategy.md)
   - 总体架构与路线图：[`docs/blueprint/02-architecture-and-roadmap.md`](docs/blueprint/02-architecture-and-roadmap.md)
   - 角色治理与验收规范：[`docs/blueprint/03-ai-governance-charter.md`](docs/blueprint/03-ai-governance-charter.md)
   - 协同流与待办编写指南：[`docs/blueprint/04-workflow-and-todo-guide.md`](docs/blueprint/04-workflow-and-todo-guide.md)
   - **待办任务总看板**：[`docs/todo/INDEX.md`](docs/todo/INDEX.md)

---

## 四、 十条工程与质量铁律（自动化门禁强制校验）

1. **分支与 Worktree 物理隔离**：多 Agent 并行时严禁共用同一工作树直接切分支；`R2` 必须在独立分支 `task/todo-<三位编号>-<slug>` 上施工，禁止 `git push --force`。
2. **白名单最小变更原则**：严格只修改所领 `docs/todo/TODO-XXX.md` 中 `allow` 列出的文件，严禁顺手格式化或重构无关文件。
3. **零新增运行时 npm 依赖**：服务端与前端保持 **100% 零第三方运行时依赖**（`package.json` 仅保留 `playwright` 供浏览器测试）。
4. **零第三方外联请求与严格 CSP**：禁止在 HTML/CSS/JS 中引入外部 CDN、Google Fonts、外链图片 `https://...`、统计脚本或未隔离 `<iframe>`。浏览与切卡期间第三方请求必须为 `0`。
5. **四方静态目录清单锁死**：`showcase/` 与 `showcase/library/` 下的文件列表受 `test/showcase.test.mjs`、`test/library.test.mjs`、`live/directory.mjs` 和 `scripts/package-live.mjs` 四方严格联合校验，禁止遗留任何未获批文件。
6. **严禁削足适履改测试**：测试失败必须修业务代码；**严禁删除、注释、`.skip` 或放宽 `test/*.mjs` 中的既有断言**。
7. **严禁隐私与运行产物入库**：禁止提交 `.sqlite*`、`.verification/`、`.worktrees/`、`.release/`、`.webshow*/`、密钥、邀请码或本机硬编码路径。
8. **跨平台与 Windows PowerShell 兼容**：在 Windows PowerShell 5.1 下禁止使用 `&&`（使用 `;` 并检查 `$LASTEXITCODE`）；新建 Worktree 若需运行 Playwright 测试，只许执行 `npm ci`（严禁 `npm install` 篡改锁文件）或复用主仓 `node_modules`，可设 `$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'` 复用系统 Chrome。
9. **全视口无溢出（320px–1707px）**：保持纸质选刊（Paper Editorial）暖纸衬线美学与高对比度交互，窄屏零横向滚动条溢出。
10. **三振熔断机制（防无效循环）**：同一待办连续 **3 次** 修复仍未通过门禁测试，或发现必须改动白名单以外的文件时，**立即停止修改代码**，输出 `[STATUS: BLOCKED - NEED R1/R0 REVIEW]` 及精确报错现场，交由高级别权限复核。

---

## 五、 完工交付标准报告格式

`R2`（或专项施工的 `R1`）在独立分支提交代码并通过门禁后，向主理人输出以下紧凑交付单：

```markdown
### [HANDOFF] 待办 <编号> 交付报告
- **执行权限与分支**：`R2` · `task/todo-<三位编号>-<slug>`（Worktree 路径：`<路径>`，最新 commit：`<short-sha>`）
- **实际修改文件**（`git diff --name-status main...HEAD`）：
  - `M path/to/file`
- **门禁与测试结果**：
  - `npm run verify:gate -- --role R2 --todo <编号>`：PASSED
  - `<专项测试命令>`：X passed, 0 failed, 0 skipped
- **实现摘要**（不超过 5 行）：
  - ...
- **待 R1 主审关注点**：
  - ...
```
