// 核对题目回看入口、案例分问和修订后容易答错的多选题。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { chapterFile, chapters } from '../.vitepress/data/chapters.ts'
import { assertQuizFile, flatten } from '../.vitepress/theme/quiz-core.ts'
import { tokenizeActiveHtml } from './build-audit-utils.mjs'

function readQuiz(id) {
  return JSON.parse(readFileSync(new URL(`../data/quizzes/${id}.json`, import.meta.url), 'utf8'))
}

const tables = new Map()
const source = readFileSync(new URL('../04-cheat-sheets/comparison-tables.md', import.meta.url), 'utf8')
for (const block of source.split(/^#### 表\s*/m).slice(1)) {
  const number = Number(block.split('：', 1)[0])
  // 前两行是表头和 Markdown 分隔线，正文行号从 1 开始。
  tables.set(number, (block.match(/^\|.*\|$/gm) ?? []).slice(2))
}

test('每道计分题都能回到本章的节，易混表号、正文行号和案例分问考点有效', () => {
  assert.ok(tables.size > 0)

  for (const chapter of chapters) {
    const file = readQuiz(chapter.id)
    assertQuizFile(file, chapter.id)
    for (const unit of flatten(file)) {
      assert.ok(unit.point?.trim(), unit.key)
      assert.ok(chapter.sections[unit.section - 1], unit.key)
      if (unit.reference !== undefined) assert.ok(tables.has(unit.reference), unit.key)
      if (unit.referenceRow !== undefined) {
        assert.ok(tables.get(unit.reference)?.[unit.referenceRow - 1], unit.key)
      }
      // 单节依据必须与回看位置一致。跨节题以主要考点为准。
      const source = unit.basis?.match(/第\s*\d+\s*章第\s*(\d+)\s*节[：:]/)
      if (source) assert.equal(unit.section, Number(source[1]), unit.key)
    }
    for (const q of file.questions.filter(q => q.type === 'case')) {
      const points = q.items.map(item => item.point?.trim())
      assert.ok(points.every(point => point && point !== q.point), q.id)
      assert.equal(new Set(points).size, points.length, q.id)
    }
  }
})

test('选项改写后保留题号，按当前选项内容核对答案', () => {
  const examples = [
    ['econ-17', 'econ-17-q08', ['预算政策', '财政补贴政策']],
    ['hr-14', 'hr-14-q10', ['提前退休', '再培训']]
  ]
  for (const [chapter, key, expected] of examples) {
    const unit = flatten(readQuiz(chapter)).find(item => item.key === key)
    assert.deepEqual(unit.answer.map(index => unit.options[index]), expected)
    assert.ok(unit.revision >= 2)
    assert.ok(unit.shortWhy)
  }
})

test('普通题与案例分问分别携带短解析和回看位置', () => {
  const car = flatten(readQuiz('econ-02')).find(item => item.key === 'econ-02-q01')
  assert.match(car.shortWhy, /A.*汽油/)
  assert.equal(car.reference, 1)
  assert.equal(car.referenceRow, 2)
  assert.match(tables.get(car.reference)[car.referenceRow - 1], /需求变动.*互补品/)
  const supplyAndDemand = flatten(readQuiz('econ-02')).find(item => item.key === 'econ-02-q10')
  assert.equal(supplyAndDemand.reference, 1)
  assert.equal(supplyAndDemand.referenceRow, undefined)
  const cases = flatten(readQuiz('hr-07')).filter(item => item.kind === 'case')
  assert.deepEqual(cases.map(item => item.section), [2, 2, 2, 3])
  assert.deepEqual(cases.map(item => item.reference), [26, 27, 27, 27])
  assert.deepEqual(cases.map(item => item.referenceRow), [2, 1, 2, 4])
  for (const [i, name] of ['双因素理论', '公平理论', '期望理论', '目标管理'].entries()) {
    const item = cases[i]
    assert.ok(tables.get(item.reference)[item.referenceRow - 1].includes(name), item.key)
  }
  assert.match(cases[0].shortWhy, /抱怨/)
})

test('每节都有随堂练习，正选题解析中的明确判定与选项字母一致', () => {
  for (const chapter of chapters) {
    const source = readFileSync(new URL(`../${chapterFile(chapter)}`, import.meta.url), 'utf8')
    const cards = tokenizeActiveHtml(source).filter(tag => tag.type === 'open' && tag.tag === 'quickcheck')
    const headings = [...source.matchAll(/^### 第\S+节\s/gm)]
    assert.equal(headings.length, chapter.sections.length, chapter.id)
    for (const [i, heading] of headings.entries()) {
      const end = headings[i + 1]?.index ?? source.indexOf('\n## ', heading.index)
      assert.ok(cards.some(card => card.index > heading.index && card.index < end), `${chapter.id} 第 ${i + 1} 节`)
    }
    for (const tag of cards) {
      const stem = tag.attrs.get('stem')
      if (!stem?.includes('正确的是') || stem.includes('不正确的是')) continue
      const explanation = tag.attrs.get('explain')
      const answer = 'ABCDE'[Number(tag.attrs.get(':answer'))]
      // 仅匹配明确的对错判断，排除术语缩写和公式中的字母。
      const labels = explanation.matchAll(/(?<![a-zA-Z])([A-E])\s*(?:项)?(?:完全)?(正确|对[）。，]|错)/g)
      for (const [, label, verdict] of labels) {
        assert.equal(label === answer, verdict !== '错', `${chapter.id} ${tag.attrs.get('title')} ${label}`)
      }
    }
  }
})

test('旧题允许缺省回看字段，错误编号与空白短解析在加载时被拒绝', () => {
  const { id, questions } = readQuiz('econ-02')
  const { section, reference, referenceRow, shortWhy, ...legacy } = questions[0]
  assertQuizFile({ id, questions: [legacy] }, id)
  assert.throws(() => assertQuizFile({ id, questions: [{ ...legacy, referenceRow }] }, id), /referenceRow/)
  for (const row of [0, -1, 1.5, '2']) {
    assert.throws(() => assertQuizFile({ id, questions: [{ ...legacy, reference, referenceRow: row }] }, id), /referenceRow/)
  }
  for (const [name, value] of [['section', 0], ['section', '1'], ['reference', -1], ['revision', 1.2], ['shortWhy', ' ']]) {
    assert.throws(() => assertQuizFile({ id, questions: [{ ...legacy, [name]: value }] }, id), new RegExp(name))
  }
})
