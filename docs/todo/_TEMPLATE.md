---
id: 0
slug: example-slug
title: 待办标题（简明动宾结构）
status: READY
min_role: R2
branch: task/todo-000-example-slug
allow:
  - path/to/allowed-file-1.js
  - path/to/allowed-file-2.css
verify:
  - node --test test/target.test.mjs
---

# 待办 000：待办标题

## 1. 背景与预期效果
- 说明本待办解决的具体产品痛点或架构问题，以及完成后用户或系统可观察到的明确效果。

## 2. 必读上下文文件（仅需阅读以下文件，免全仓扫描）
- `path/to/context-1.js`（说明需关注的函数或数据结构）
- `path/to/allowed-file-1.js`

## 3. 分步详细实施方案
1. **第一步（数据/状态层）**：给出精确的字段名、函数签名、边界处理规则。
2. **第二步（交互/逻辑层）**：给出精确的 DOM 结构、CSP/XSS 安全转义要求、响应式尺寸约束（320px–1707px）。
3. **第三步（测试覆盖）**：说明在哪个测试文件新增哪些具体回归断言（严禁删改既有测试断言）。

## 4. 严禁触碰的边界与红线
- 严禁修改 `allow` 列表以外的任何文件（包括禁止修改 `docs/todo/**`）。
- 严禁新增第三方 npm 依赖或引入外部网络请求。

## 5. 自检与门禁验收命令
```powershell
npm run verify:gate -- --role R2 --todo <编号>
node --test test/target.test.mjs
```
