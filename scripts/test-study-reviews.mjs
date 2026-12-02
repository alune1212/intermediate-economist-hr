import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick } from 'vue'
import { addDays, diffCalendarDays, isCalendarDate, today } from '../.vitepress/theme/calendar.ts'
import { collectDueReviews, calcDaysLeft, evaluatePhase } from '../.vitepress/theme/study.ts'
import { loadState, setStatus } from '../.vitepress/theme/store.ts'

test('按本地日期选择今天，跨夏令时仍按自然日计算复习和阶段进度', (t) => {
  const previousTimeZone = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'
  t.after(() => {
    if (previousTimeZone === undefined) delete process.env.TZ
    else process.env.TZ = previousTimeZone
  })

  const time = new Date('2028-03-12T07:30:00Z')
  assert.equal(today(time), '2028-03-11')
  assert.equal(calcDaysLeft('2028-03-13', time.getTime()), 2)
  assert.equal(addDays('2028-03-11', 2), '2028-03-13')
  assert.equal(diffCalendarDays('2028-03-13', '2028-03-12'), 1)
  assert.equal(diffCalendarDays('2028-11-05', '2028-11-06'), -1)
  assert.deepEqual(evaluatePhase({ start: '2028-03-11', end: '2028-03-13' }, '2028-03-12'), { state: 'current', pct: 50 })
})

test('日期契约接受闰日并拒绝会被 Date 自动进位的值', () => {
  assert.equal(isCalendarDate('2028-02-29'), true)
  assert.equal(isCalendarDate('2027-02-29'), false)
  assert.equal(isCalendarDate('2028-02-30'), false)
  assert.equal(isCalendarDate('2028-2-9'), false)
  assert.equal(isCalendarDate('2028-02-09T00:00:00Z'), false)
  assert.equal(addDays('2028-02-28', 2), '2028-03-01')
})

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

test('离开首次读取进度的组件后仍能保存学习状态', async (t) => {
  const saved = new Map()
  const localStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const win = Object.assign(new EventTarget(), { navigator: { locks: { request: async (_key, task) => task() } } })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) }
  })
  t.after(() => {
    delete globalThis.window
    if (localStorageDescriptor) Object.defineProperty(globalThis, 'localStorage', localStorageDescriptor)
    else delete globalThis.localStorage
  })

  const chapterScope = effectScope()
  chapterScope.run(loadState)
  chapterScope.stop()

  setStatus('hr-01', 'learning')
  await nextTick()
  assert.equal(JSON.parse(saved.get('ehr:v2')).progress['hr-01'].status, 'learning')
})
