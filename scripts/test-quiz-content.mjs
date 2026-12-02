import assert from 'node:assert/strict'
import test from 'node:test'
import { assertQuizFile, flatten } from '../.vitepress/theme/quiz-core.ts'
import statistics from '../data/quizzes/econ-24.json' with { type: 'json' }
import accounting from '../data/quizzes/econ-30.json' with { type: 'json' }
import labourContract from '../data/quizzes/hr-01.json' with { type: 'json' }

test('应收账款按报表附件二规定的科目余额扣除坏账准备', () => {
  const question = accounting.questions.find((item) => item.id === 'econ-30-q03')
  assert.deepEqual(question.answer.map((index) => question.options[index]), [String(260 - 20)])
})

test('三个集中趋势指标不能单独确定偏态方向', () => {
  const question = statistics.questions.find((item) => item.id === 'econ-24-q07')
  assert.deepEqual(question.answer.map((index) => question.options[index]), ['无法判断'])
})

test('题库契约兼容旧题可选元数据，并保留案例题继承与覆盖', () => {
  const sample = labourContract.questions.find((q) => q.type === 'case')
  const origin = 'past-exam-adapted'
  const basis = '劳动合同法实施条例'
  const items = sample.items.slice(0, 2).map(({ origin, basis, point, ...item }) => item)
  items[1].origin = 'syllabus-original'
  const file = { id: labourContract.id, questions: [{ ...sample, origin, basis, items }] }
  assertQuizFile(file, labourContract.id)
  const units = flatten(file)
  assert.deepEqual(units.map((unit) => [unit.key, unit.origin, unit.basis, unit.point]), [
    [items[0].id, origin, basis, sample.point],
    [items[1].id, 'syllabus-original', basis, sample.point]
  ])

  const { origin: _origin, basis: _basis, point: _point, ...legacy } = accounting.questions[0]
  assertQuizFile({ id: accounting.id, questions: [legacy] }, accounting.id)
})

test('题库契约拒绝错误章节、题型、选项、答案下标及案例小题', () => {
  const { id, questions } = labourContract
  const single = questions.find((q) => q.type === 'single')
  const multi = questions.find((q) => q.type === 'multi')
  const caseQuestion = questions.find((q) => q.type === 'case')
  for (const [file, message] of [
    [null, /题库 应为对象/],
    [{ id: 'econ-01', questions: [single] }, /题库 id/],
    [{ id, questions: null }, /题库 questions/],
    [{ id, questions: [null] }, /questions\[0\] 应为对象/],
    [{ id, questions: [{ ...single, id: 18 }] }, /questions\[0\]\.id/],
    [{ id, questions: [{ ...single, origin: 'toString' }] }, /questions\[0\]\.origin/],
    [{ id, questions: [{ ...single, type: 'unknown' }] }, /未知题型/],
    [{ id, questions: [{ ...single, options: [1, '乙', '丙', '丁'] }] }, /4 个非空字符串/],
    [{ id, questions: [{ ...single, answer: [0, 1] }] }, /答案个数/],
    [{ id, questions: [{ ...single, answer: [4] }] }, /答案下标越界/],
    [{ id, questions: [{ ...multi, answer: [0, 0] }] }, /重复下标/],
    [{ id, questions: [{ ...caseQuestion, items: {} }] }, /案例小题应为 2–5 道/],
    [{ id, questions: [{ ...caseQuestion, items: [caseQuestion.items[0], null] }] }, /items\[1\] 应为对象/]
  ]) {
    assert.throws(() => assertQuizFile(file, id), message)
  }
})

test('题库契约保护章节作答和错题本使用的题号', () => {
  const { id, questions } = labourContract
  const single = questions.find((q) => q.type === 'single')
  const caseQuestion = questions.find((q) => q.type === 'case')
  const [first, second] = caseQuestion.items
  for (const [invalidQuestions, message] of [
    [[{ ...single, id: 'econ-01-q01' }], /questions\[0\]\.id 应以 hr-01- 开头/],
    [[single, single], /questions\[1\]\.id 题目 id 重复/],
    [[{ ...caseQuestion, items: [first, { ...second, id: single.id }] }], /items\[1\]\.id 应以/],
    [[{ ...caseQuestion, items: [first, first] }], /items\[1\]\.id 题目 id 重复/],
    [[{ ...single, id: first.id }, caseQuestion], /items\[0\]\.id 题目 id 重复/]
  ]) {
    assert.throws(() => assertQuizFile({ id, questions: invalidQuestions }, id), message)
  }
})
