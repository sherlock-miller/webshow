# 03 · WebShow `R0 / R1 / R2` 角色权限体系与多终端协同开发宪章

> **立法目的**：本项目支持主理人与协作者在同一时段开启多个开发终端与 AI Agent（如 ChatGPT、Trae、Antigravity、WorkBuddy、Claude Code、Cursor 等）并行推进研发。  
> 为确保多终端并发施工**零主干污染、零工作区踩踏、零安全退化、算力资源按职责精准配置**，本项目实行严格的 **`R0 / R1 / R2` 三级角色权限制度**。

---

## 一、 三级角色权限定义（Role Clearance Matrix）

所有进入本项目的 AI Agent 在收到 **“继续项目开发”** 等启动口令时，**不得预设自身权限，必须首先询问主理人授予以下哪一级会话权限**；主理人根据当前任务性质与对各终端 Agent 特长的了解动态分配角色：

| 权限等级 | 角色正式名称 | 授权职责范围 | 严禁越权红线 |
| :--- | :--- | :--- | :--- |
| **`R0`** | **总架构与规划师**<br>*(Chief Architect & Planner)* | 1. 制定与演进产品战略、技术架构蓝图（`docs/blueprint/**`）与项目宪章（`AGENTS.md`）<br>2. 将阶段目标拆解为**颗粒度清晰、方案详尽的编号待办**（`docs/todo/TODO-XXX.md`）并登记至 [`docs/todo/INDEX.md`](../todo/INDEX.md)<br>3. 仲裁跨模块架构冲突与 `R1`/`R2` 上报的疑难阻塞 | 默认专注于顶层设计与方案制定，不直接下场修改日常业务功能代码 |
| **`R1`** | **主审合并官与核心攻坚师**<br>*(Lead Reviewer & Core Integrator)* | 1. **主审与合并（唯一合并权）**：对已完工的 `task/todo-*` 或协作者分支执行零信任 `git diff` 审查，运行全量自动化门禁，裁决打回或合并入 `main`，并同步更新 `docs/todo/INDEX.md` 待办状态<br>2. **核心底座攻坚**：执行最低权限要求为 `R1` 的高敏/跨端架构待办（涉及 `L0`/`L1` 核心区）<br>3. 协助补充或细化待办实施方案 | 严禁跳过 `npm run verify:gate -- --role R1 --full` 盲目合入主干；严禁合入任何包含跳过测试、弱化断言或未授权修改的分支 |
| **`R2`** | **专项研发执行官**<br>*(Dedicated Feature Executor)* | 1. 接收主理人指派的单个待办编号（如 `待办 3`）<br>2. 在**独立分支 `task/todo-<三位编号>-<slug>` 与物理隔离 Worktree** 中，严格按照 `docs/todo/TODO-XXX.md` 已定稿的实施方案与 `allow` 文件白名单完成编码与测试<br>3. 运行 `npm run verify:gate -- --role R2 --todo <编号>` 通过后提交至任务分支，输出标准交付报告 | **1. 严禁在 `main` 或 `gh-pages` 直接修改或提交**<br>**2. 严禁执行向主干的 `git merge` 或 `git push --force`**<br>**3. 严禁修改 `L0` 核心底座文件、`docs/todo/**` 及待办白名单以外的任何文件**<br>**4. 严禁新增 npm 依赖或删改既有测试断言** |

---

## 二、 启动握手协议（“继续项目开发”标准交互流）

为实现在任意客户端“一句话唤醒”，所有 Agent 必须遵循以下标准化对话协议：

### 场景 1：主理人仅发送“继续项目开发”（未指明权限）
Agent 只读查阅 `AGENTS.md` 与 `docs/todo/INDEX.md` 后，立即询问：
> 已加载 WebShow 项目开发宪章。请指定我本次会话的身份权限等级（**`R0` 总架构与规划** / **`R1` 主审合并与核心攻坚** / **`R2` 专项研发执行**）。

### 场景 2：主理人回复 `R2`（专项研发执行）
1. Agent 读取 `docs/todo/INDEX.md` 中状态为 `READY` 且 `最低权限 = R2` 的全部待办，并执行只读命令 `git branch --list "task/*"` 与 `git worktree list` 检查是否有其他 Agent 正在施工同一编号；
2. 向主理人清晰列出可认领的编号待办菜单（若某编号已存在本地 `task/todo-XXX-*` 分支，必须注明 `[已有在途分支]` 以防重复指派），询问：**“请指定本次分配给我的待办编号（例如回复：待办 3）。”**
3. 主理人回复 **“待办 3”** 后：
   - Agent 精读 `docs/todo/TODO-003.md` 及其指定的【必读上下文文件】（无需全仓盲搜）；
   - 自动按第三节规范建立隔离 Worktree 与 `task/todo-003-<slug>` 分支并开始执行。

### 场景 3：主理人回复 `R1`（主审合并与核心攻坚）
1. Agent 自动检查所有尚未合入 `main` 的开发分支（`git branch --no-merged main`）以及 `docs/todo/INDEX.md` 中 `最低权限 = R1` 的待办；
2. 向主理人呈现 **【待验收合并分支清单】** 与 **【R1 待攻坚待办清单】**，请主理人点选本次执行的动作。

### 场景 4：主理人回复 `R0`（总架构与规划）
1. Agent 汇总当前路线图所处阶段与待办看板余量；
2. 请主理人指示本次要规划的新特性方向（随后编写详细技术方案写入 `docs/todo/TODO-XXX.md` 并登记至 `docs/todo/INDEX.md`）或需仲裁的架构议题。

*(注：若主理人首句直接输入快捷指令，如“继续项目开发，R2，执行待办 4”或“R1 验收待办 3”，Agent 校验无冲突后可直接跳过中间追问进入执行态。)*

---

## 三、 Git 分支拓扑与多 Agent 自动 Worktree 物理隔离规范

### 1. 分支拓扑规范
```
main (受保护主干 —— 仅 R1 验收通过后合入)
 ├── gh-pages (公开静态发布分支 —— 仅从已合入 main 的提交经 git subtree split --prefix=showcase 快进发布)
 ├── task/todo-001-<slug>   ◀── 标准编号待办分支（R1 或 R2 施工统一使用三位数字编号前缀）
 ├── task/todo-002-<slug>
 └── feat/<author>/<slug>   ◀── 外部人类合作开发者特性分支
```

### 2. 多 Agent 同机并发「自动 Worktree 物理隔离」机制
当主理人同时在电脑上打开多个 Agent 客户端指向同一个项目目录时，如果直接在根目录执行 `git checkout -b ...`，会导致所有窗口的工作目录被同时切走而互相覆盖！为此确立两条铁律：

1. **自动沙盒化隔离（`.worktrees/`）**：
   - `.gitignore` 已将 `/.worktrees/` 列入忽略范围。
   - 任何 `R2`（或并行开发某待办的 `R1`）在认领 `待办 N` 后，若检测到当前工作目录位于主仓库共享目录（或当前分支为 `main`），**严禁在原目录直接 `git checkout`**，必须创建独立 Worktree：
     ```powershell
     git worktree add .worktrees/todo-00N-<slug> -b task/todo-00N-<slug> main
     ```
   - 此后该 Agent 的一切代码读写、测试运行与 `git commit` 均在 `.worktrees/todo-00N-<slug>` 子目录内独立完成，主目录始终保持干净停留在 `main`！
   - 若当前目录本身已是外部工具（如 Antigravity Worktrees）预先分配的独立专属工作树且无其他并发任务占用，则可直接在该工作树内基于 `main` 创建 `task/todo-00N-<slug>` 分支。
2. **为什么禁止 `R2` 修改 `docs/todo/INDEX.md`？**
   - 当 4 个 `R2` Agent 同时在 4 个分支完成待办 3、4、5、6 时，若它们各自在分支里修改 `docs/todo/INDEX.md` 勾选完成，合入 `main` 时必定产生 100% 的看板文件冲突。
   - 因此 **`docs/todo/**` 对 `R2` 严格只读**；统一由 **`R1` 主审官** 在将分支合入 `main` 时一并更新 `docs/todo/INDEX.md` 的完成状态与提交记录！

---

## 四、 文件领地三级访问控制（`L0 / L1 / L2`）

仓库全量路径按架构敏感度划分为三级领地，并由 `scripts/verify-gate.mjs` 强制守护：

### 🔴 `L0` 核心底座区（`R2` 绝对禁入 · 仅限 `R1`/`R0` 按职责操作）
- **身份鉴权与外部授权**：`live/auth.mjs`、`live/github.mjs`
- **数据库内核与完整性事务**：`live/db.mjs`
- **外网探测与 SSRF 隔离边界**：`live/probe.mjs`、`live/relay.mjs`、`live/checks.mjs`
- **生产部署、打包与运维通道**：`deploy/**`、`scripts/package-live.mjs`、`scripts/package-linux.mjs`、`scripts/connect.mjs`
- **宪章、蓝图、待办中心与门禁锁**：`AGENTS.md`、`CLAUDE.md`、`.trae/**`、`.cursorrules`、`docs/blueprint/**`、`docs/todo/**`、`scripts/verify-gate.mjs`、`package.json`、`package-lock.json`

### 🟡 `L1` 业务契约与骨架区（须在待办方案 `allow` 中显式授权，由 `R1` 逐行重点审查）
- **服务端业务与接口层**：`live/server.mjs`、`live/api.mjs`、`live/works.mjs`、`live/community.mjs`、`live/admin.mjs`、`live/directory.mjs`
- **核心 HTML 入口（涉 CSP 与四方文件清单）**：`showcase/index.html`、`showcase/community.html`、`showcase/library/index.html`、`live/public/index.html`
- **既有回归测试套件**：`test/*.mjs`（**仅允许新增测试用例或按新规格追加断言，严禁删除、注释、`.skip` 或放宽既有断言！**）

### 🟢 `L2` 模块实现与内容数据区（常规 `R2` 待办主战场，按每单 `allow` 白名单精准开放）
- **前端样式与独立交互模块**：`showcase/*.css`、`showcase/*.js`、`showcase/library/*.css`、`showcase/library/*.js`、`live/public/*.css`、`live/public/*.js`
- **编辑选刊与原创题图**：`showcase/picks.js`、`showcase/prints.js`、`docs/field-notes.md`
- **大学圈与离线数据管线**：`showcase/library/campuses.js`、`scripts/library/*.py`、`scripts/library/*.txt`、`scripts/*.mjs`（非打包/门禁类新工具脚本）
- **新增专项测试与普通说明文档**：`test/new-*.test.mjs`、`docs/*.md`（不含 `blueprint/` 与 `todo/`）

---

## 五、 三振熔断汇报机制（3-Strike Escalation Protocol）

为防止执行过程中遇到架构边界阻碍时产生盲目试错与代码劣化：
1. **第 1 ~ 2 次门禁或测试未通过**：对照错误堆栈与 `TODO-XXX.md` 的实施方案精准定位修复；
2. **第 3 次尝试仍未通过（或发现必须修改 `allow` 白名单以外的文件才能实现）**：
   - **立即触发三振熔断，停止继续改写代码！**
   - 保持现场干净，向主理人输出 **`[STATUS: BLOCKED - NEED R1/R0 REVIEW]`**，附上：1) 已尝试的修复路径；2) 完整报错信息；3) 涉及的白名单外契约瓶颈。
   - 由主理人指派 `R1` 或 `R0` 审视方案后调整待办白名单或接手解决。

---

## 六、 `R1` 主审合并官 8 步零信任验收 SOP

当 `R1` 收到主理人指令验收某待办分支（如 `task/todo-003-campus-batch2`）时，严格执行以下 8 步：

1. **只读核对待办契约**：打开对应的 `docs/todo/TODO-003.md`，确认其 `allow` 白名单、设计约束与验收标准。
2. **Git 变更范围核查**：运行 `git log main..task/todo-003-campus-batch2 --oneline` 与 `git diff --name-status main...task/todo-003-campus-batch2`，确认无任何白名单外文件、无临时产物残留。
3. **逐行代码质量与安全审计**：运行 `git diff main...task/todo-003-campus-batch2`，排查：
   - 是否完全符合 `TODO-003.md` 规定的技术实现路径？
   - 是否有 XSS（未转义 `innerHTML`）、破坏 CSP、违反零外联原则或 SSRF 隐患？
   - 是否有弱化测试断言、硬编码假数据应付测试的行为？
   - 是否保持 320px–1707px 纸质选刊排版无溢出？
4. **独立执行全量门禁与专项测试**（在对应 Worktree 或检出该分支后执行）：
   ```powershell
   $env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
   npm run verify:gate -- --role R1 --todo 3 --full
   ```
   *(若涉及 Python 网站库脚本或数据，同步执行 `python scripts/library/test_library.py`)*
5. **裁决分支去向**：
   - **不达标（REJECT）**：输出精确到文件与行号的《整改意见单》，保留原分支供继续修复，绝不带病合入 `main`。
   - **完全达标（APPROVE）**：进入第 6 步执行合并。
6. **干净合入 `main` 并更新待办总看板**：
   ```powershell
   git checkout main
   git merge --no-ff task/todo-003-campus-batch2 -m "Merge todo-003: <清晰的一句话功能摘要>"
   ```
   随后在 `main` 上编辑 [`docs/todo/INDEX.md`](../todo/INDEX.md)，将该待办状态更新为 `DONE`（记录合入 commit 短哈希），提交看板更新。
7. **主干最终健康校验**：在 `main` 运行 `npm run verify:gate -- --role R1` 确保主干静态红线与离线构建 100% 绿灯。
8. **清理隔离环境**：清理对应的已合并 Worktree（`git worktree remove .worktrees/todo-003-...`）与本地临时分支（`git branch -d task/todo-003-...`），向主理人汇报验收合并完成。
