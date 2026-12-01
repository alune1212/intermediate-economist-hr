import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, nextTick } from 'vue'
import { collectDueReviews } from '../.vitepress/theme/study.ts'
import { loadState, setStatus } from '../.vitepress/theme/store.ts'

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
