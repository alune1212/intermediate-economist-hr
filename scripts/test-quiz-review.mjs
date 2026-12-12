// 走真实组件和存档操作，核对章末选择、错因、按考点重练和回读后的作答状态。
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { loadVueModule, mountTestComponent, setupDomGlobals, TestNode, Vue } from './vue-harness.mjs'

const { doc } = setupDomGlobals()
const component = (name) => loadVueModule(`.vitepress/theme/components/${name}.vue`).default
const Quiz = component('Quiz')
const MistakeBook = component('MistakeBook')
const store = loadVueModule('.vitepress/theme/store.ts')
const quiz = loadVueModule('.vitepress/theme/quiz.ts')
const { routeSearch } = loadVueModule('.vitepress/theme/navigation.ts')
const { addDays, today } = loadVueModule('.vitepress/theme/calendar.ts')
const { REVIEW_DAYS } = loadVueModule('.vitepress/data/plan.ts')
store.loadState()

const unit = {
  key: 'hr-07-q01', chapter: 'hr-07', kind: 'single', section: 1,
  stem: '喜欢工作本身是哪类动机？', options: ['内源性动机', '外源性动机', '甲', '乙'],
  answer: [0], point: '内源性动机', shortWhy: '看乐趣来自哪里。',
  explain: '工作本身带来的乐趣属于内源性动机。外部奖励属于另一种情形。',
  basis: '第一节', reference: 1, revision: 2
}

function button(panel, text) {
  const node = panel.find((n) => n.tag === 'button' && n.textContent().includes(text))
  assert.ok(node, `应有“${text}”按钮`)
  return node
}

async function mountQuiz(t, units = [unit], mode = 'chapter') {
  const mounted = mountTestComponent(Quiz, { id: mode === 'chapter' ? 'hr-07' : undefined, units, mode })
  t.after(mounted.unmount)
  await Vue.nextTick()
  return mounted.root
}

async function change(input, value) {
  input.value = value
  input.dispatchEvent({ type: 'change', target: input })
  await Vue.nextTick()
}

test('逐题解析可看原文和依据，回到原题后保持作答、错因和加练日期', async (t) => {
  await store.resetState()
  const root = await mountQuiz(t)
  const panel = root.find((n) => n.props.role === 'tabpanel')
  const anchor = new TestNode('span')
  const paragraph = (textContent, nextElementSibling = null) => ({
    matches: (selector) => selector === 'p', textContent, nextElementSibling
  })
  anchor.nextElementSibling = { nextElementSibling: paragraph('开头段。', paragraph('内源性动机来自工作本身。')) }
  t.mock.method(doc, 'getElementById', (id) => id === 'section-1' ? anchor : null)

  assert.match(panel.textContent(), /选项已更新/)
  assert.doesNotMatch(panel.textContent(), /看乐趣来自哪里/)
  const wrong = panel.findAll((n) => n.props.type === 'radio')[1]
  await change(wrong)
  button(panel, '检查答案').click()
  await Vue.nextTick()
  assert.equal(panel.find((n) => n.props.class === 'ehr-explain-body').textContent(), unit.shortWhy)
  assert.match(panel.find((n) => n.tag === 'details').textContent(), /外部奖励.*依据：第一节/)
  const excerpt = panel.find((n) => n.tag === 'details' && n.textContent().includes('就地回读'))
  excerpt.open = true
  excerpt.dispatchEvent({ type: 'toggle', target: excerpt })
  await Vue.nextTick()
  assert.match(excerpt.textContent(), /内源性动机来自工作本身/)
  assert.doesNotMatch(excerpt.textContent(), /开头段/)
  const table = panel.find((n) => n.props.href?.endsWith('comparison-tables#compare-1'))
  assert.equal(table.props.target, '_blank')
  assert.equal(table.props.rel, 'noopener')
  await change(panel.find((n) => n.tag === 'select'), '概念混淆')
  await change(panel.find((n) => n.props.type === 'checkbox'))
  assert.equal(store.state.revisit['hr-07:1'], addDays(today(), 1))
  button(panel, '回看第 1 节讲义').click()
  await Vue.nextTick()
  assert.equal(doc.activeElement, anchor)
  button(anchor, '回到第 1 题').click()
  await Vue.nextTick()
  assert.equal(doc.activeElement, panel.find((n) => n.tag === 'legend'))
  assert.equal(wrong.props.checked, true)
  assert.equal(wrong.props.disabled, true)
  assert.equal(store.state.mistakes['m2:hr-07-q01'].wrong, 1)

  button(root, '重新作答本轮').click()
  await Vue.nextTick()
  button(panel, '检查答案').click()
  await Vue.nextTick()
  assert.equal(store.state.mistakes['m2:hr-07-q01'].wrong, 2)
  assert.equal(store.state.mistakes['m2:hr-07-q01'].reason, '概念混淆')
  const reason = panel.find((n) => n.tag === 'select')
  assert.equal(reason.props.value, '概念混淆')
  await change(reason, '')
  assert.equal(store.state.mistakes['m2:hr-07-q01'].reason, undefined)
})

test('整卷按实际分值播报得分率，失分定位和回读都回到原题，不重复计分', async (t) => {
  await store.resetState()
  store.setQuizMode('exam')
  const second = { ...unit, kind: 'multi', key: 'hr-07-q09', answer: [0, 1] }
  const root = await mountQuiz(t, [unit, second])
  const paper = root.findAll((n) => n.props.role === 'tabpanel')[1]
  const items = paper.findAll((n) => n.props.class === 'ehr-paper-item')
  const anchor = new TestNode('span')
  t.mock.method(doc, 'getElementById', (id) => id === 'section-1' ? anchor : items.find((n) => n.props.id === id))
  await change(items[0].find((n) => n.props.type === 'radio'))
  await change(items[1].find((n) => n.props.type === 'checkbox'))
  button(paper, '提交整卷').click()
  await Vue.nextTick()
  assert.match(root.find((n) => n.props['aria-live'] === 'polite').textContent(), /1.5 \/ 3（得分率 50%）/)
  assert.doesNotMatch(root.textContent(), /正确率/)
  button(root, '回看第 2 题').click()
  assert.equal(doc.activeElement, items[1])
  button(items[1], '回看第 1 节讲义').click()
  await Vue.nextTick()
  button(anchor, '回到第 2 题').click()
  assert.equal(doc.activeElement, items[1])
  assert.equal(store.state.mistakes['m2:hr-07-q09'].wrong, 1)
  assert.equal(store.state.quiz['hr-07'].last, 1.5)
  assert.match(root.find((n) => n.props.href?.includes('mistakes/')).props.href, /mistakes\/\?chapter=hr-07$/)
})

test('章末摸底不改进度，加入复习与一轮完成沿用首学日，已巩固不会降级', async (t) => {
  await store.resetState()
  const root = await mountQuiz(t)
  await change(root.find((n) => n.props.type === 'radio'))
  button(root, '检查答案').click()
  await Vue.nextTick()
  assert.match(root.textContent(), /得分率 100%/)
  assert.doesNotMatch(root.textContent(), /这题错在哪/)
  button(root, '仅作摸底').click()
  await Vue.nextTick()
  assert.equal(store.getProgress('hr-07').status, 'todo')
  assert.equal(store.getProgress('hr-07').firstDate, undefined)
  assert.equal(store.state.quiz['hr-07'].last, 1)
  button(root, '加入复习').click()
  await Vue.nextTick()
  assert.equal(store.getProgress('hr-07').status, 'learning')
  const first = store.getProgress('hr-07').firstDate
  assert.equal(first, today())
  assert.ok(root.textContent().includes(addDays(first, REVIEW_DAYS[0])))
  store.toggleReview('hr-07', 0)
  await Vue.nextTick()
  button(root, '标记一轮完成').click()
  await Vue.nextTick()
  assert.equal(store.getProgress('hr-07').status, 'done')
  assert.equal(store.getProgress('hr-07').firstDate, first)
  assert.ok(root.textContent().includes(addDays(first, REVIEW_DAYS[1])))
  store.setStatus('hr-07', 'solid')
  await Vue.nextTick()
  assert.doesNotMatch(root.textContent(), /标记一轮完成|加入复习|仅作摸底/)
  assert.match(root.textContent(), /本章已巩固/)
  assert.equal(store.getProgress('hr-07').status, 'solid')
  const link = root.find((n) => n.tag === 'a' && n.textContent().includes('下一章'))
  assert.equal(link.props.target, '_blank')
  assert.match(link.props.href, /#first-question$/)
  store.saveSection('hr-08', 1)
  await Vue.nextTick()
  assert.match(link.props.href, /ch08-leadership#section-1$/)
})

test('同章单选题稳定打散，保留题号、选项下标和案例顺序', async (t) => {
  await store.resetState()
  const singles = Array.from({ length: 8 }, (_, i) => ({
    ...unit, type: 'single', id: `hr-07-q0${i + 1}`, stem: `例题 ${i + 1}`, answer: [i % 4]
  }))
  const questions = [...singles, {
    id: 'hr-07-c01', type: 'case', material: '材料',
    items: [1, 2].map((i) => ({ ...unit, id: `hr-07-c01-${i}`, stem: `案例 ${i}` }))
  }]
  t.mock.method(quiz, 'loadQuiz', async () => ({ id: 'hr-07', questions }))
  let previous
  for (let run = 0; run < 2; run++) {
    const mounted = mountTestComponent(Quiz, { id: 'hr-07' })
    t.after(mounted.unmount)
    await setImmediate()
    const paper = mounted.root.findAll((n) => n.props.role === 'tabpanel')[1]
    const order = paper.findAll((n) => n.props.class === 'ehr-q-stem-text').map((n) => n.textContent())
    assert.deepEqual(order.slice(-2), ['案例 1', '案例 2'])
    const original = singles.map((q) => q.stem)
    assert.notDeepEqual(order.slice(0, 8), original)
    assert.deepEqual(order.slice(0, 8).sort(), original)
    if (previous) assert.deepEqual(order, previous)
    previous = order
    for (const item of paper.findAll((n) => n.props.class === 'ehr-paper-item').slice(0, 8)) {
      const question = singles.find((q) => item.textContent().includes(q.stem))
      const correct = item.findAll((n) => n.props.type === 'radio')[question.answer[0]]
      assert.ok(correct.props.name.endsWith(question.id))
      await change(correct)
    }
    button(paper, '提交整卷').click()
    await Vue.nextTick()
    assert.equal(store.state.quiz['hr-07'].last, 8)
  }
})

test('错题本按章预选并按考点累计排序，定向重做不混入其他题，回看讲义在新标签打开', async (t) => {
  await store.resetState()
  const questions = [1, 2, 3, 4].map((i) => ({
    ...unit, id: `hr-07-q0${i}`, type: 'single', point: i <= 2 ? '内源性动机' : `其他考点 ${i}`
  }))
  const other = { ...questions[0], id: 'econ-01-q01', point: '其他章节' }
  quiz.quizIds.push('hr-07', 'econ-01')
  t.after(() => { quiz.quizIds.splice(-2); routeSearch.value = '' })
  t.mock.method(quiz, 'loadQuiz', async (id) => ({ id, questions: id === 'hr-07' ? questions : [other] }))
  const mistakes = Object.fromEntries([...questions, other].map((q, i) => [`m2:${q.id}`, {
    chapter: q.id.slice(0, -4), streak: i === 0 ? 1 : 0, wrong: [2, 3, 1, 4, 6][i],
    addedAt: '2026-01-01', reason: '审题失误'
  }]))
  await store.importState(JSON.stringify({ ...JSON.parse(store.exportState()), mistakes }))
  routeSearch.value = '?chapter=hr-07'
  const { root, unmount } = mountTestComponent(MistakeBook)
  t.after(unmount)
  await setImmediate()
  const list = root.find((n) => n.props.class === 'ehr-point-list')
  assert.doesNotMatch(list.textContent(), /其他章节/)
  assert.match(list.find((n) => n.tag === 'li').textContent(), /内源性动机.*失分 5 次.*审题失误/)
  button(list, '重练 2 题').click()
  await Vue.nextTick()
  assert.match(root.textContent(), /本轮重做共 2 题/)
  assert.equal(root.findAll((n) => n.props.class === 'ehr-paper-item').length, 2)
  const panel = root.find((n) => n.props.role === 'tabpanel')
  await change(panel.find((n) => n.props.type === 'radio'))
  button(panel, '检查答案').click()
  await Vue.nextTick()
  assert.equal(store.state.mistakes['m2:hr-07-q01'], undefined)
  assert.equal(panel.find((n) => n.props.href?.endsWith('#section-1')).props.target, '_blank')
  button(panel, '下一题').click()
  await Vue.nextTick()
  button(panel, '检查答案').click()
  await Vue.nextTick()
  assert.doesNotMatch(root.textContent(), /仅作摸底|一轮完成/)
  button(root, '再练本轮剩余 1 题').click()
  await Vue.nextTick()
  assert.equal(root.findAll((n) => n.props.class === 'ehr-paper-item').length, 1)
  assert.ok(root.find((n) => n.props.type === 'radio').props.name.endsWith('hr-07-q02'))
  assert.equal(store.state.mistakes['m2:hr-07-q02'].reason, '审题失误')
  assert.equal(store.state.quiz['hr-07'], undefined)
})

test('定位明确时回看易混表正文行，打开新标签保留原卷', async (t) => {
  await store.resetState()
  const root = await mountQuiz(t, [{ ...unit, referenceRow: 2 }])
  const panel = root.find(n => n.props.role === 'tabpanel')
  await change(panel.find(n => n.props.type === 'radio'))
  button(panel, '检查答案').click()
  await Vue.nextTick()
  const link = panel.find(n => n.props.href?.endsWith('comparison-tables#compare-1-row-2'))
  assert.equal(link.props.target, '_blank')
  assert.match(link.textContent(), /第 2 行/)
})
