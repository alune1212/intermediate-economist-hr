import assert from 'node:assert/strict'
import test from 'node:test'
import { collectDueReviews } from '../.vitepress/theme/study.ts'

test('跨日追加新到期节点，保留本次打卡可供撤销，重新进入时只显示待办', () => {
  const reviews = {
    'hr-07': { firstDate: '2026-11-27', status: 'learning', reviews: [false, false, false] },
    'hr-08': { firstDate: '2026-11-28', status: 'learning', reviews: [false, false, false] }
  }
  const getProgress = (id) => reviews[id] ?? { status: 'todo', reviews: [] }
  const checkedHere = new Set()

  const [first] = collectDueReviews('2026-11-29', getProgress, checkedHere)
  assert.equal(first.key, 'hr-07::0')

  reviews['hr-07'].reviews[0] = true
  checkedHere.add(first.key)
  assert.deepEqual(
    collectDueReviews('2026-11-30', getProgress, checkedHere).map(({ key, overdueDays }) => [key, overdueDays]),
    [['hr-07::0', 1], ['hr-08::0', 0]]
  )
  assert.deepEqual(collectDueReviews('2026-11-30', getProgress).map(({ key }) => key), ['hr-08::0'])

  reviews['hr-07'].reviews[0] = false
  checkedHere.delete(first.key)
  assert.deepEqual(collectDueReviews('2026-11-30', getProgress, checkedHere).map(({ key }) => key), [
    'hr-07::0', 'hr-08::0'
  ])
})
