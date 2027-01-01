---
id: 12
slug: bookmark-html-export
title: 收藏夹跨格式零锁定导出（标准浏览器书签 HTML + JSON）
status: READY
min_role: R2
branch: task/todo-012-bookmark-html-export
allow:
  - showcase/library/library.js
  - live/public/discovery.js
  - test/library.test.mjs
verify:
  - node --test test/library.test.mjs
  - npm run test:live
---

# 待办 012：收藏夹跨格式零锁定导出（标准浏览器书签 HTML + JSON）

## 1. 背景与预期效果
待办 1（`04dd985`）、待办 4（`5b39a0b`）与待办 7（`8d0b42d`）均已合入 `main`，可由 `R2` 执行。

「原站主权与零锁定」是 WebShow 的核心产品理念：读者在 WebShow 收藏了一批好网站后，应当可以随时把它们带走，一键导入到 Chrome / Edge / Firefox / Safari 浏览器原生书签栏中直接回访原作者。目前账号版仅支持导出 JSON，公开网站库收藏仅存于 `localStorage`。

本待办为公开网站库收藏视图与账号版收藏页统一补齐**「导出浏览器书签 (.html)」**（标准 `NETSCAPE-Bookmark-file-1` 格式）与 JSON 导出能力。

## 2. 必读上下文文件
- `showcase/library/library.js`（查看 `saved` 收藏集合存储与收藏筛选视图顶部操作区）
- `live/public/discovery.js`（查看账号版现有收藏导出 JSON 的实现位置与下载触发方式）
- `test/library.test.mjs`

## 3. 分步详细实施方案
1. **编写严格防 XSS 转义的标准 Netscape 书签生成器**：
   - 生成符合各大桌面浏览器导入标准的格式：
     ```html
     <!DOCTYPE NETSCAPE-Bookmark-file-1>
     <META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
     <TITLE>Webshow 收藏</TITLE>
     <H1>Webshow 收藏</H1>
     <DL><p>
       <DT><A HREF="https://..." ADD_DATE="...">站点标题</A>
     </DL><p>
     ```
   - **安全铁律（严防存储型 XSS）**：所有写入 HTML 属性与文本节点的 `url` 与 `title` **必须经过严格的 HTML 实体转义**（`&` → `&amp;`、`<` → `&lt;`、`>` → `&gt;`、`"` → `&quot;`、`'` → `&#39;`），且仅允许导出 `https://` 协议的有效在架条目！
2. **接入公开网站库与账号版收藏页**：
   - 在公开网站库（`showcase/library/library.js`）切换到「收藏」筛选且非空时，提供简洁的「导出书签」按钮（生成 `Blob` 下载 `webshow-bookmarks.html`）；
   - 在账号版（`live/public/discovery.js`）收藏管理区，在保留原有「导出 JSON」按钮旁补充「导出书签 HTML」按钮，只导出当前可分发（`active`）的收藏原网址。
3. **补充自动化回归与安全转义测试（`test/library.test.mjs`）**：
   - 在 `test/library.test.mjs` 中测试收藏站点后触发书签导出内容校验：确认包含 `<!DOCTYPE NETSCAPE-Bookmark-file-1>`、原站完整 HTTPS 链接，并对含有 `&` 或特殊字符的标题做了完整实体转义，绝不产生未转义标签。

## 4. 严禁触碰的边界与红线
- 严禁修改 `showcase/library/index.html` 若非在 `allow` 名单内（直接通过 `library.js` 动态挂载在收藏状态栏内，保持 HTML 静态骨架零变动）。
- 严禁影响既有 JSON 导出功能的兼容性。

## 5. 自检与门禁验收命令
```powershell
$env:WEBSHOW_BROWSER_CHANNEL = 'chrome'
npm run verify:gate -- --role R2 --todo 12
node --test test/library.test.mjs
npm run test:live
```
