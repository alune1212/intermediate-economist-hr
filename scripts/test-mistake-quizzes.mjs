import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { flatten } from '../.vitepress/theme/quiz-core.ts'
import { mistakeKey } from '../.vitepress/theme/mistake-identity.ts'
import { useMistakeQuizzes } from '../.vitepress/theme/mistake-quizzes.ts'
import { createQuizRound, gradeSingleUnit, selectOptionInRound } from '../.vitepress/theme/quiz-session.ts'

const chapterOrder = ['econ-02', 'hr-01']
const files = new Map(chapterOrder.map((id) => [
  id, JSON.parse(readFileSync(new URL(`../data/quizzes/${id}.json`, import.meta.url), 'utf8'))
]))
const keys = Object.fromEntries([...files.values()].flatMap(flatten).map((unit) => [unit.key, mistakeKey(unit)]))
const mistake = (chapter) => ({ chapter, addedAt: '2026-01-01', wrong: 1, streak: 0 })

function setup(t, loadQuiz) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const records = ref()
  const view = scope.run(() => useMistakeQuizzes(() => records.value, chapterOrder, loadQuiz))
  return { records, ...view }
}

test('空错题本无请求，多章错题按章去重且以题库顺序匹配案例小题', async (t) => {
  const calls = []
  const view = setup(t, async (id) => {
    calls.push(id)
    return files.get(id)
  })
  assert.equal(view.loading.value, true)
  view.records.value = {}
  await nextTick()
  assert.deepEqual(calls, [])
  assert.equal(view.loading.value, false)

  view.records.value = {
    [keys['hr-01-c01-1']]: mistake('hr-01'),
    [keys['hr-01-q01']]: mistake('hr-01'),
    'hr-01-deleted': mistake('hr-01'),
    [keys['econ-02-q01']]: mistake('econ-02'),
    'hr-99-q01': mistake('hr-99')
  }
  await setImmediate()

  assert.deepEqual(calls, chapterOrder)
  assert.deepEqual(view.mistakes.value.map(({ key }) => key), ['econ-02-q01', 'hr-01-q01', 'hr-01-c01-1'])
  assert.equal(view.mistakes.value.at(-1).kind, 'case')
  assert.equal(view.loading.value, false)
  assert.deepEqual(view.unmatched.value.map(([id]) => id), ['hr-01-deleted', 'hr-99-q01'])
  assert.equal(Object.keys(view.records.value).length, 5)
})

test('导入与跨标签页替换期间复用请求，清空后旧结果不能恢复错题', async (t) => {
  const first = Promise.withResolvers()
  const second = Promise.withResolvers()
  const calls = []
  const view = setup(t, (id) => {
    calls.push(id)
    return id === 'econ-02' ? first.promise : second.promise
  })
  view.records.value = { [keys['econ-02-q01']]: mistake('econ-02') }
  await nextTick()
  view.records.value = {
    [keys['econ-02-q02']]: mistake('econ-02'),
    [keys['hr-01-q01']]: mistake('hr-01')
  }
  await nextTick()
  assert.deepEqual(calls, chapterOrder)

  view.records.value = { [keys['hr-01-q01']]: mistake('hr-01') }
  second.resolve(files.get('hr-01'))
  await setImmediate()
  assert.deepEqual(view.mistakes.value.map(({ key }) => key), ['hr-01-q01'])
  assert.equal(view.loading.value, false)

  view.records.value = {}
  await nextTick()
  assert.deepEqual(view.mistakes.value, [])
  assert.equal(view.loading.value, false)
  first.resolve(files.get('econ-02'))
  await setImmediate()
  assert.deepEqual(view.mistakes.value, [])
  assert.deepEqual(calls, chapterOrder)
})

test('失败章可绕过缓存重试，保留成功章和原错题记录', async (t) => {
  const retry = Promise.withResolvers()
  const calls = []
  const view = setup(t, async (id, cache) => {
    calls.push([id, cache])
    if (id !== 'hr-01') return files.get(id)
    if (cache === 'reload') return retry.promise
    throw new Error('网络错误')
  })
  const original = { [keys['econ-02-q01']]: mistake('econ-02'), [keys['hr-01-q01']]: mistake('hr-01') }
  view.records.value = original
  await setImmediate()
  assert.equal(view.failed.value, true)
  assert.deepEqual(view.unmatched.value, [])
  assert.equal(view.loading.value, false)
  assert.deepEqual(view.mistakes.value.map(({ key }) => key), ['econ-02-q01'])

  const pending = view.retryFailed()
  await view.retryFailed()
  assert.equal(view.failed.value, true)
  assert.equal(view.loading.value, true)
  retry.resolve(files.get('hr-01'))
  await pending

  assert.equal(view.failed.value, false)
  assert.equal(view.loading.value, false)
  assert.deepEqual(view.mistakes.value.map(({ key }) => key), ['econ-02-q01', 'hr-01-q01'])
  assert.deepEqual(view.records.value, original)
  assert.deepEqual(calls, [['econ-02', undefined], ['hr-01', undefined], ['hr-01', 'reload']])
})

test('新一轮只使用仍在错题本中的题，上一轮仍保留已移出题的解析', async (t) => {
  const view = setup(t, async (id) => files.get(id))
  view.records.value = {
    [keys['hr-01-q01']]: { ...mistake('hr-01'), streak: 1 },
    [keys['hr-01-q02']]: { ...mistake('hr-01'), streak: 1 }
  }
  await setImmediate()

  const store = { mistakes: view.records.value, quiz: {} }
  const previous = createQuizRound(view.mistakes.value, 'mistakes')
  const removed = previous.units[0]
  for (const option of removed.answer) selectOptionInRound(previous, removed, option)
  assert.equal(gradeSingleUnit(previous, removed.key, store, '2026-01-02').removedFromMistakes, true)
  assert.ok(previous.units[0].explain)

  const current = createQuizRound(view.mistakes.value, 'mistakes')
  assert.deepEqual(current.units.map(({ key }) => key), ['hr-01-q02'])
  const last = current.units[0]
  for (const option of last.answer) selectOptionInRound(current, last, option)
  assert.equal(gradeSingleUnit(current, last.key, store, '2026-01-02').removedFromMistakes, true)
  assert.deepEqual(view.mistakes.value, [])
  assert.ok(current.units[0].explain)
})
