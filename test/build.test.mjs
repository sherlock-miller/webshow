import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { buildHTML } from '../scripts/export-html.mjs'

test('同一源码重复构建得到相同的单文件，不依赖本机路径和服务', async () => {
  const html = await buildHTML()
  assert.ok(html === await buildHTML(), '重复构建必须得到完全相同的内容')
  assert.ok(html === await readFile(new URL('../Webshow.html', import.meta.url), 'utf8'),
    '请运行 npm run build 重新生成 Webshow.html')
  assert.ok(html.startsWith('<!doctype html>'))
  assert.ok(html.includes('采样观察室') && html.includes('演示指南'))
  assert.ok(!/\/Users\/|127\.0\.0\.1|\.webshow\/|localhost:|\uFFFD|\?{3}/.test(html))
  assert.ok(!/<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"|^\s*import\s/m.test(html))
})

test('离线版只打包一份共用的作品样式', async () => {
  const html = await buildHTML()
  assert.equal(html.match(/@keyframes orbits\b/g)?.length, 1)
})
