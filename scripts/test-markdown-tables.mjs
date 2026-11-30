import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer, resolveConfig } from 'vitepress'

test('具名滚动区内的 Markdown 表格保留属性与表头语义，内表不再占默认 Tab 停靠点', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { srcDir, markdown, site } = await resolveConfig(root)
  const renderer = await createMarkdownRenderer(srcDir, markdown, site.base)
  const html = renderer.render([
    '## 表格示例', '',
    '| 项目 | 说明 |', '| --- | --- |', '| 甲 | 示例 |', '',
    '{#example .sample-table}', '',
    '| 项目 | 说明 |', '| --- | --- |', '| 乙 | 示例 |'
  ].join('\n'))

  const tableTags = html.match(/<table\b[^>]*>/g)
  assert.equal(tableTags?.length, 2)
  assert.ok(tableTags.every((tag) => !tag.includes('tabindex')))
  assert.match(tableTags[0], /id="example"/)
  assert.match(tableTags[0], /class="sample-table"/)
  assert.match(html, /class="ehr-table-wrap" role="region" aria-label="表格示例数据表"/)
  assert.match(html, /<th scope="col">项目<\/th>/)
})
