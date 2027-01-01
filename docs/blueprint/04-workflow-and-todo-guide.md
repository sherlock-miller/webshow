# 04 · 多客户端日常并行操作手册与待办方案（Todo Spec）编写规范

> **定位**：本手册说明主理人如何在日常开发中仅用一句 **“继续项目开发”**，同时驱动多个客户端 Agent（ChatGPT、Trae、Antigravity、WorkBuddy、Claude Code、Cursor 等）有条不紊地并行开发、验收与合入；同时规定 `R0` / `R1` 编写新待办实施方案的统一工业标准。

---

## 一、 全客户端自动适配机制（零长提示词复制）

本仓库已在根目录预置了主流 AI 客户端的全部自动加载入口，所有入口均指向唯一权威宪章 [`AGENTS.md`](../../AGENTS.md)：

| 客户端 / Agent 环境 | 自动读取的仓库规则入口 |
| :--- | :--- |
| **ChatGPT / Codex / Antigravity / WorkBuddy / OpenCode** | [`AGENTS.md`](../../AGENTS.md) |
| **Trae** | [`.trae/rules/project_rules.md`](../../.trae/rules/project_rules.md) + [`AGENTS.md`](../../AGENTS.md) |
| **Claude Code** | [`CLAUDE.md`](../../CLAUDE.md) + [`AGENTS.md`](../../AGENTS.md) |
| **Cursor / Windsurf** | [`.cursorrules`](../../.cursorrules) + [`AGENTS.md`](../../AGENTS.md) |

---

## 二、 主理人日常多开并发实战演练（四步标准流）

### 第 1 步：规划与补充待办池（按需唤醒 `R0`）
当你想推进一批新特性或有了新产品点子时，打开你选定担任架构规划的客户端：
1. 你输入：**`继续项目开发`**
2. AI 询问本次身份权限 → 你回复：**`R0`**
3. AI 汇报当前路线图进度与待办池余量 → 你描述新需求（如：*“帮我规划站长私房邻站推荐功能，拆成 2~3 个互不冲突的待办方案”*）
4. `R0` 会把每个子任务的技术实现细节、边界条件、`allow` 文件白名单与测试方法写透，生成 `docs/todo/TODO-013.md`、`TODO-014.md` 并登记到 [`docs/todo/INDEX.md`](../todo/INDEX.md)。

### 第 2 步：多开终端并行派发执行任务（并发唤醒多个 `R2`）
你可以同时打开 **Trae**、**WorkBuddy**、**Antigravity** 三个窗口（哪怕它们打开的都是同一个项目主目录也不会冲突！）：
- **在窗口 A**：
  1. 你输入：**`继续项目开发`**
  2. AI 询问权限 → 你回复：**`R2`**
  3. AI 展示当前可认领的 `R2` 待办列表 → 你回复：**`待办 3`**
  4. AI 自动建立 `.worktrees/todo-003-campus-batch2` 独立隔离工作区与 `task/todo-003-campus-batch2` 分支，只读 `TODO-003.md` 施工，完成后自动跑 `npm run verify:gate -- --role R2 --todo 3` 并提交到该分支。
- **与此同时在窗口 B**：
  1. 你输入：**`继续项目开发`** → 回复 **`R2`** → 回复 **`待办 4`**
  2. 窗口 B 会自动检测到 `task/todo-003-*` 已有分支并提示你，而你选的 `待办 4` 会在 `.worktrees/todo-004-flow-mobile-return` 独立目录运行，**与窗口 A 物理隔离、100% 零干扰**！
- *(快捷口令技巧：熟悉后你也可以第一句话直接发 **`继续项目开发，身份 R2，执行待办 5`**，AI 核对无冲突后会一步到位直接开工！)*

### 第 3 步：集中验收与安全合入主干（唤醒 `R1`）
当窗口 A、B、C 陆续输出 `### [HANDOFF] 待办 X 交付报告` 后，打开你选定担任主审官的客户端：
1. 你输入：**`继续项目开发`** → 回复 **`R1`**
2. `R1` 自动扫描并列出所有待验收分支（如 `task/todo-003-campus-batch2`、`task/todo-004-flow-mobile-return`）
3. 你回复：**`依次验收并合并待办 3 和待办 4`**
4. `R1` 严格按 8 步零信任 SOP 逐行审查 `git diff`、运行 `npm run verify:gate -- --role R1 --todo 3 --full` 全量回归测试：
   - **通过**：合入 `main`、勾选更新 `docs/todo/INDEX.md` 状态为 `DONE`、清理 `.worktrees/todo-003-*` 临时目录；
   - **未通过**：给出精确到行号的整改意见，你直接让原窗口的 `R2` 继续修复即可。

### 第 4 步：遭遇三振熔断时的升级处理
若某个 `R2` 连续 3 次未通过门禁，按宪章它会立即停手并输出 `[STATUS: BLOCKED - NEED R1/R0 REVIEW]`。你只需让 `R1` 查看该分支现场（一句 `R1 排查并接手分支 task/todo-00X-...`），即可快速破局，绝不空耗额度。

---

## 三、 `R0 / R1` 编写待办实施方案（`docs/todo/TODO-XXX.md`）强制标准

为了让 `R2` 无需猜测架构、不走弯路、且能被 `scripts/verify-gate.mjs` 自动读取白名单校验，**每一份 `docs/todo/TODO-XXX.md` 顶部必须包含标准 YAML 元数据头（Frontmatter）**，结构严格遵循 [`docs/todo/_TEMPLATE.md`](../todo/_TEMPLATE.md)：

1. **元数据头必填字段（供门禁脚本自动解析，严禁省缺）**：
   - `id`：整数编号（如 `3`，对应文件名 `TODO-003.md` 与口令“待办 3”）
   - `slug`：小写英文短横线标识（如 `campus-batch2`）
   - `title`：清晰中文标题
   - `status`：`READY`（待认领） / `DONE`（已验收合入）
   - `min_role`：`R2`（常规专项待办） 或 `R1`（涉及 `L0` 核心底座或跨端骨架的高敏待办）
   - `branch`：`task/todo-<三位编号>-<slug>`
   - `allow`：精确到文件的相对路径列表（**门禁脚本将直接锁定此列表，`R2` 修改列表外任何文件均会被拦截！**）
   - `verify`：除通用门禁外必跑的专项测试命令列表
2. **并行无冲突拆单准则（`R0` 拆单铁律）**：
   - 同一批次处于 `READY` 状态的多个 `R2` 待办，其 `allow` 文件白名单应**尽可能正交无交集**；
   - 若两个待办必须修改同一个文件，应在待办看板 [`docs/todo/INDEX.md`](../todo/INDEX.md) 的【并行分组 / 依赖】列明确注明先后依赖（如“建议在待办 2 合入后执行”），从源头消灭合并冲突！
