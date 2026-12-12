import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

setupDomGlobals()
// Vue 在重置滑块时会检查根节点类型，内存宿主没有浏览器构造函数。
globalThis.Document ??= class {}
globalThis.ShadowRoot ??= class {}
const theme = fileURLToPath(new URL('../.vitepress/theme/', import.meta.url))
const SubjectLab = loadVueModule(theme + 'components/SubjectLab.vue').default
const store = loadVueModule(theme + 'store.ts')
store.loadState()

async function mount(t, id, mode = 'guided') {
  store.setReadingMode(mode)
  const { root, nextTick, unmount } = mountTestComponent(SubjectLab, { id })
  t.after(unmount)
  // 等待按章异步引入的组件完成首次渲染。
  await setImmediate()
  const button = label => root.find(n => n.tag === 'button' && n.textContent().trim() === label)
  async function click(label) {
    const item = button(label)
    assert.ok(item, '缺少按钮 ' + label)
    item.click()
    await nextTick()
  }
  async function slide(value) {
    const input = root.find(n => n.tag === 'input' && n.props.type === 'range')
    assert.ok(input?.props.id)
    assert.ok(root.find(n => n.tag === 'label' && n.props.for === input.props.id))
    input.value = String(value)
    input.dispatchEvent({ type: 'input', target: input })
    await nextTick()
  }
  return { root, text: () => root.textContent(), button, click, slide }
}

test('咖啡图先预测再揭示，换场景清除上次的预测和 B 点', async t => {
  const { root, click, text } = await mount(t, 'econ-02')
  const graph = () => root.find(n => n.tag === 'svg' && n.props.role === 'img')
  assert.doesNotMatch(graph().props['aria-label'], /Q₁/)
  await click('点动')
  assert.match(text(), /猜对了/)
  assert.match(graph().props['aria-label'], /原曲线.*14 元/)
  assert.equal(graph().findAll(n => n.tag === 'circle').length, 2)
  await click('果茶涨价')
  assert.equal(graph().findAll(n => n.tag === 'circle').length, 1)
  assert.doesNotMatch(text(), /猜对了/)
  await click('点动')
  assert.match(text(), /再看价格/)
  assert.match(graph().props['aria-label'], /右平移.*同为 18 元/)
  await click('线动')
  assert.match(text(), /猜对了/)
})

test('九人组中位数必须选中第 5 位，改极端值只改变均值，八人组须取两项平均', async t => {
  const { root, text, click, slide } = await mount(t, 'econ-24')
  const rank = async i => {
    root.find(n => n.props['aria-label']?.startsWith('第 ' + i + ' 位，')).click()
    await setImmediate()
  }
  assert.match(text(), /均值18 千元中位数待选/)
  await rank(4)
  assert.match(text(), /中位数待选/)
  await rank(5)
  assert.match(text(), /中位数9 千元/)
  await slide(16)
  assert.match(text(), /均值10 千元中位数9 千元/)
  await click('还原本组')
  assert.match(text(), /均值18 千元中位数待选/)
  await click('八人组')
  await rank(5)
  assert.match(text(), /中位数待选/)
  await rank(4)
  assert.match(text(), /中位数7.5 千元/)
  await slide(120)
  assert.match(text(), /中位数7.5 千元/)
})

test('违法试用期按期满工资乘以实际超期月数，覆盖 0 月、法定上限和全部履行', async t => {
  const { root, text, click, slide } = await mount(t, 'hr-05')
  assert.ok(root.find(n => n.tag === 'a' && n.props.href.startsWith('https://www.samr.gov.cn/')))
  assert.doesNotMatch(text(), /18000 元/)
  await click('5000 元')
  assert.match(text(), /5000 元是试用期工资/)
  assert.match(text(), /6000 × 3 = 18000 元/)
  await click('6000 元')
  assert.match(text(), /选对了/)
  for (const months of [0, 1, 2, 3, 4, 5, 6]) {
    await slide(months)
    const count = Math.max(months - 2, 0)
    assert.equal(text().match(/已超期/g)?.length ?? 0, count)
    assert.equal(text().match(/未履行/g)?.length ?? 0, 6 - months)
    assert.ok(text().includes(count ? '6000 × ' + count + ' = ' + 6000 * count + ' 元' : '赔偿金为 0 元'))
  }
})

test('工单线索答对才开放下一条，复习模式可收起和继续，结束后可重练', async t => {
  const { root, text, click, button } = await mount(t, 'hr-07', 'review')
  assert.equal(button('展开练习').props['aria-expanded'], 'false')
  await click('展开练习')
  assert.equal(button('收起练习').props['aria-expanded'], 'true')
  await click('能力')
  assert.equal(button('查看下一条线索'), null)
  await click('环境')
  await click('查看下一条线索')
  assert.match(text(), /操作回放/)
  assert.equal(root.find(n => n.focused && n.props.tabindex === '-1')?.textContent().includes('操作回放'), true)
  await click('能力')
  await click('收起练习')
  await click('展开练习')
  await click('查看下一条线索')
  assert.match(text(), /换个条件/)
  await click('激励')
  await click('重新诊断')
  assert.match(text(), /审批记录/)
  assert.equal(button('查看下一条线索'), null)
})
