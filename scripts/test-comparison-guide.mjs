import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

setupDomGlobals()
const guide = loadVueModule(fileURLToPath(new URL('../.vitepress/theme/components/ComparisonGuide.vue', import.meta.url))).default

test('表名索引与 36 个原表标题、锚点和并排摘要一一对应', t => {
  const source = readFileSync(new URL('../04-cheat-sheets/comparison-tables.md', import.meta.url), 'utf8')
  const titles = [...source.matchAll(/^#### 表 (\d+)：.+$/gm)]
  const index = mountTestComponent(guide)
  t.after(index.unmount)
  const links = index.root.findAll(n => n.tag === 'a')
  assert.equal(titles.length, 36)
  assert.equal(links.length, titles.length)
  for (const [i, [title, number]] of titles.entries()) {
    assert.equal(Number(number), i + 1)
    assert.equal(links[i].props.href, '#compare-' + number)
    assert.ok(source.includes(`<span id="compare-${number}" class="ehr-section-anchor" tabindex="-1"></span>\n\n${title}\n\n<ComparisonGuide :number="${number}" />`))
    const pair = mountTestComponent(guide, { number: Number(number) })
    assert.equal(pair.root.findAll(n => n.tag === 'strong' && n.textContent().length > 0).length, 2)
    pair.unmount()
  }
})

test('支持按表号、概念和英文缩写检索，清空恢复全部链接', async t => {
  const { root, nextTick, unmount } = mountTestComponent(guide)
  t.after(unmount)
  const field = root.find(n => n.tag === 'input')
  async function filter(value) {
    field.value = value
    field.dispatchEvent({ type: 'input', target: field })
    await nextTick()
    return root.findAll(n => n.tag === 'a').map(n => n.props.href)
  }
  assert.deepEqual(await filter('表 1'), ['#compare-1'])
  assert.deepEqual(await filter('分层抽样'), ['#compare-14'])
  assert.deepEqual(await filter('gdp'), ['#compare-6'])
  assert.deepEqual(await filter('表 100'), [])
  assert.match(root.textContent(), /没有匹配/)
  assert.equal((await filter('')).length, 36)
})
