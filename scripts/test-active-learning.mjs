import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { chapters, chapterFile } from '../.vitepress/data/chapters.ts'
import { lessons, sectionPrompts } from '../.vitepress/data/lessons.ts'
import { recallPrompts } from '../.vitepress/data/recall.ts'
import { flatten } from '../.vitepress/theme/quiz-core.ts'
import { reviewSection, sectionRevisits, selectNextMissionChapter, validBookmark } from '../.vitepress/theme/study.ts'
import { emptyProgress } from '../.vitepress/theme/study-state.ts'
import { loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const chapter = id => chapters.find(c => c.id === id)
const hr = chapter('hr-07')
const ec = chapter('econ-02')

test('各章提问、变式及口述核对齐全，每节均有独立练习或明确的口述答案', () => {
  const ids = chapters.map(c => c.id).sort()
  assert.deepEqual(Object.keys(lessons).sort(), ids)
  assert.deepEqual(Object.keys(recallPrompts).sort(), ids)
  for (const c of chapters) {
    const { section, topic, open, variant, transfer } = lessons[c.id]
    assert.ok(c.sections[section - 1] && topic.trim(), c.id)
    assert.equal(new Set([open.stem, variant.stem, transfer.stem]).size, 3, c.id)
    for (const prompt of [open, variant, transfer]) assert.ok(prompt.stem.trim() && prompt.why.trim(), c.id)
    for (const { options, answer } of [open, variant]) {
      assert.ok(Number.isInteger(answer) && options[answer]?.trim(), c.id)
      assert.ok(options.length >= 2 && options.length <= 5, c.id)
      assert.equal(new Set(options).size, options.length, c.id)
    }
    const markdown = readFileSync(root + chapterFile(c), 'utf8')
    const prompts = recallPrompts[c.id]
    assert.equal(prompts.length, (markdown.match(/^- \[[ xX]\] /gm) ?? []).length, c.id)
    assert.equal(new Set(prompts).size, prompts.length, c.id)
    for (const question of prompts) assert.ok(question.endsWith('？'), question)
    const questions = flatten(JSON.parse(readFileSync(root + 'data/quizzes/' + c.id + '.json', 'utf8')))
    for (let i = 1; i <= c.sections.length; i++) {
      const key = c.id + ':' + i
      assert.ok(questions.some(u => u.section === i && u.kind !== 'case') || sectionPrompts[key]?.why, key)
    }
  }
})

test('推荐先接续最近的有效书签，缺失、同时间与整章完成都能回退', () => {
  const data = {}
  const read = id => data[id] ?? emptyProgress()
  const current = () => selectNextMissionChapter(read)?.id
  assert.equal(current(), hr.id)
  data[ec.id] = { ...emptyProgress(), status: 'learning', bookmark: { section: 2, at: 7 } }
  data[hr.id] = { ...emptyProgress(), status: 'learning', bookmark: { section: 1, at: 7 } }
  assert.equal(current(), hr.id)
  data[ec.id].bookmark.at++
  assert.equal(current(), ec.id)
  data[ec.id].bookmark.section = 99
  assert.equal(validBookmark(ec, read(ec.id)), undefined)
  assert.equal(current(), hr.id)
  data[hr.id].status = 'done'
  assert.equal(current(), ec.id)
  assert.equal(selectNextMissionChapter(read, [hr]), null)
  const entries = sectionRevisits({ 'hr-07:4': '2026-01-01', 'hr-07:1': '2026-10-02', 'econ-02:1': '2026-10-01' })
  assert.deepEqual(entries.map(e => e.key), ['econ-02:1', 'hr-07:1'])
})

test('先复习最近读过的节，未读过入口节时不会把新知识当成到期变式', () => {
  const rec = { ...emptyProgress(), studied: [2, 3], bookmark: { section: 2, at: 1 } }
  assert.equal(reviewSection(hr, rec, 1, 0), 2)
  assert.equal(reviewSection(hr, rec, 1, 1), 3)
  assert.equal(reviewSection(hr, rec, 1, 2), 2)
  rec.studied.push(1)
  assert.equal(reviewSection(hr, rec, 1, 1), 1)
  assert.equal(reviewSection(ec, emptyProgress(), 1), 1)
})

setupDomGlobals()
const theme = root + '.vitepress/theme/'
const store = loadVueModule(theme + 'store.ts')
const clock = loadVueModule(theme + 'study-clock.ts')
const component = name => loadVueModule(theme + 'components/' + name + '.vue').default
const button = (app, label) => app.root.find(n => n.tag === 'button' && n.textContent().includes(label))
const click = async (app, label) => {
  const control = button(app, label)
  assert.ok(control, '找不到按钮 ' + label)
  control.click()
  await app.nextTick()
}
store.loadState()

test('只看题或尝试章首判断不排日程，读完并继续才更新书签，记住已学节', async t => {
  await store.resetState()
  const app = mountTestComponent(component('LearningPrompt'), { chapter: chapter('econ-01') })
  t.after(() => app.unmount())
  assert.equal(app.root.find(n => n.tag === 'a').props.href, '#本章导读')
  const first = lessons['econ-01'].open
  await click(app, first.options[first.answer])
  assert.equal(app.root.find(n => n.tag === 'a').props.href, '#section-3')
  assert.equal(store.getProgress('econ-01').firstDate, undefined)
  assert.equal(store.getProgress('econ-01').evidence.open.firstCorrect, true)
  const stop = mountTestComponent(component('SectionFinish'), { id: hr.id, section: 1 })
  t.after(() => stop.unmount())
  await stop.nextTick()
  stop.root.find(n => n.tag === 'a').click()
  await stop.nextTick()
  assert.equal(store.getProgress(hr.id).bookmark.section, 1)
  assert.deepEqual([...store.getProgress(hr.id).studied], [1])
  assert.match(stop.root.textContent(), /下次复习/)
  assert.deepEqual(Object.keys(store.state.quiz), [])
})

test('首页在已读节和未读节之间提供明确选择，已测未读另行提示', async t => {
  await store.resetState()
  await store.importState(JSON.stringify({
    progress: {}, mistakes: {}, quiz: { 'hr-07': { at: '2026-12-01', best: 26, last: 26, total: 26 } }
  }))
  const app = mountTestComponent(component('HomeWorkbench'))
  t.after(() => app.unmount())
  await app.nextTick()
  assert.match(app.root.textContent(), /已自测，尚未安排复习/)
  store.saveSection(hr.id, 1)
  await app.nextTick()
  const href = label => app.root.find(n => n.tag === 'a' && n.textContent().includes(label)).props.href
  assert.ok(href('回看第 1 节').endsWith('#section-1'))
  assert.ok(href('继续第 2 节').endsWith('#section-2'))
  store.saveSection(hr.id, 2)
  store.saveSection(hr.id, 3)
  await app.nextTick()
  assert.ok(href('做章末自测').endsWith('#自测题'))
})

test('复习口述、变式和迁移分别保存，确认前不打卡，答错后可约明天，手动撤销仍保留首答', async t => {
  await store.resetState()
  const { addDays, today } = loadVueModule(theme + 'calendar.ts')
  const rec = { status: 'learning', firstDate: addDays(today(), -21), studied: [1], reviews: [false, false, false] }
  await store.importState(JSON.stringify({ progress: { 'hr-07': rec } }))
  clock.refreshStudyClock()
  const app = mountTestComponent(component('HomeWorkbench'))
  t.after(() => app.unmount())
  await app.nextTick()
  const record = () => store.getProgress(hr.id)
  assert.match(app.root.textContent(), /权限不足/)
  await click(app, '核对思路')
  await click(app, '讲清楚了')
  assert.equal(record().reviews[0], false)
  await click(app, '完成这次复习')
  await click(app, '继续复习')
  const variant = lessons[hr.id].variant
  await click(app, variant.options[(variant.answer + 1) % variant.options.length])
  await click(app, '再答一次')
  await click(app, variant.options[variant.answer])
  assert.equal(record().evidence.variant.firstCorrect, false)
  assert.equal(record().evidence.variant.result, 'correct')
  await click(app, '完成这次复习')
  await click(app, '继续复习')
  assert.match(app.root.textContent(), /退款权限/)
  await click(app, '核对思路')
  await click(app, '还没想清楚')
  await click(app, '本次打卡，明天再练')
  assert.equal(record().evidence.transfer.result, 'unsure')
  assert.equal(store.state.revisit['hr-07:1'], addDays(today(), 1))
  assert.deepEqual([...record().reviews], [true, true, true])
  store.toggleReview(hr.id, 1)
  await app.nextTick()
  await click(app, '继续复习')
  assert.match(app.root.textContent(), /变式重练/)
  assert.deepEqual(Object.keys(store.state.quiz), [])
})

test('速记自评可改，查看答案不会写入自评、章测或错题', async t => {
  await store.resetState()
  const card = mountTestComponent(component('RecallCard'), { id: hr.id, number: 1, prompt: '问题？' })
  t.after(() => card.unmount())
  await card.nextTick()
  await click(card, '看答案')
  assert.equal(store.state.ratings?.['hr-07:1'], undefined)
  await click(card, '还要再练')
  assert.equal(store.state.ratings['hr-07:1'].level, 'again')
  await click(card, '问题')
  await click(card, '想起来了')
  assert.equal(store.state.ratings['hr-07:1'].level, 'known')
  assert.deepEqual(Object.keys(store.state.mistakes), [])
  assert.deepEqual(Object.keys(store.state.quiz), [])
})
