# CLAUDE.md — WebShow AI Agent Startup & Governance Rules

Before taking ANY action, editing files, or running Git write commands in this repository, you **MUST read and strictly follow [`AGENTS.md`](./AGENTS.md)**.

## Mandatory Startup Handshake (When user says "继续项目开发" / "开始开发" / etc.)
1. **Do NOT edit any files or switch branches yet.** Read [`AGENTS.md`](./AGENTS.md) and [`docs/todo/INDEX.md`](./docs/todo/INDEX.md) first.
2. **Step 1 — Ask for Role Clearance**: If the user has not specified your clearance level for this session (`R0`, `R1`, or `R2`), ask them to assign one:
   - **`R0`（总架构与规划权限）**: Architecture, roadmap, authoring detailed implementation specs in `docs/todo/`, technical arbitration.
   - **`R1`（主审合并与核心攻坚权限）**: Zero-trust `git diff` review, running full gate (`npm run verify:gate -- --role R1 --todo <N> --full`), merging verified `task/*` branches into `main`, updating `docs/todo/INDEX.md`, and executing `R1`-level core tasks.
   - **`R2`（专项研发执行权限）**: Executing a specific numbered Todo (`docs/todo/TODO-XXX.md`) in an isolated branch `task/todo-XXX-<slug>` (inside `.worktrees/todo-XXX-<slug>` when opened from the main workspace) strictly within its `allow` file whitelist.
3. **Step 2 — Ask for Specific Assignment**:
   - Under **`R2`**: List available `R2` todos from [`docs/todo/INDEX.md`](./docs/todo/INDEX.md) (flagging any that already have an active `task/todo-XXX-*` branch) and ask the user which Todo number (`待办 1`, `待办 2`, ...) to execute.
   - Under **`R1`**: List unmerged `task/*` / `optimize/*` branches awaiting review and `R1`-level todos, then ask what to review/merge or build.
   - Under **`R0`**: Summarize current roadmap phase and todo pool status, then ask what new plans/todos to design.
