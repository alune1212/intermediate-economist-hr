import assert from 'node:assert/strict'
import test from 'node:test'
import statistics from '../data/quizzes/econ-24.json' with { type: 'json' }
import accounting from '../data/quizzes/econ-30.json' with { type: 'json' }

test('应收账款按报表附件二规定的科目余额扣除坏账准备', () => {
  const question = accounting.questions.find((item) => item.id === 'econ-30-q03')
  assert.deepEqual(question.answer.map((index) => question.options[index]), [String(260 - 20)])
})

test('三个集中趋势指标不能单独确定偏态方向', () => {
  const question = statistics.questions.find((item) => item.id === 'econ-24-q07')
  assert.deepEqual(question.answer.map((index) => question.options[index]), ['无法判断'])
})
