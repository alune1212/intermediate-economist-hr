// 多个独立模块模拟同源标签页，控制浏览器锁与 storage 事件的先后顺序。
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { isReadonly, nextTick } from 'vue'
import { createQuizRound, selectOptionInRound } from '../.vitepress/theme/quiz-session.ts'

let moduleId = 0
const key = 'ehr:v2'
const legacyKey = 'ehr:v1'

const single = {
  key: 'econ-02-q01', chapter: 'econ-02', kind: 'single',
  stem: '单选题', options: ['正确项', '错误项'], answer: [0], explain: '单选解析'
}
const multi = { ...single, key: 'econ-02-q02', kind: 'multi', stem: '多选题', answer: [0, 1] }

function gradeAnswer(page, option, mode = 'chapter') {
  const round = createQuizRound([single], mode)
  selectOptionInRound(round, single, option)
  return page.gradeQuizUnit(round, single.key)
}

function submitChapter(page, units, answered = units) {
  const round = createQuizRound(units, 'chapter', single.chapter)
  for (const unit of answered) {
    for (const option of unit.answer) selectOptionInRound(round, unit, option)
  }
  return page.submitQuizPaper(round)
}

function browser(t, initial) {
  const disk = new Map(initial ? [[legacyKey, JSON.stringify(initial)]] : [])
  const queue = []
  const access = { readable: true, writable: true, removable: true }
  let writes = 0
  const storage = {
    getItem(name) {
      if (!access.readable) throw new Error('无法读取')
      return disk.get(name) ?? null
    },
    setItem(name, value) {
      if (!access.writable) throw new Error('无法写入')
      disk.set(name, value)
      writes++
    },
    removeItem(name) {
      if (!access.removable) throw new Error('无法移除')
      disk.delete(name)
    }
  }
  const locks = { request: (_name, task) => new Promise((resolve, reject) => {
    queue.push(() => { try { resolve(task()) } catch (err) { reject(err) } })
  }) }
  for (const name of ['window', 'localStorage']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name])
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  async function tab() {
    const win = Object.assign(new EventTarget(), { navigator: { locks } })
    Object.defineProperty(globalThis, 'window', { configurable: true, value: win })
    const store = await import(`../.vitepress/theme/store.ts?tab=${moduleId++}`)
    store.loadState()
    return { ...store, win }
  }
  async function flush() {
    await nextTick()
    let rounds = 0
    while (queue.length) {
      assert.ok(rounds++ < 20, '远端同步不应引起循环写入')
      queue.shift()()
      await nextTick()
    }
  }
  function notify(tab, changedKey = key) {
    tab.win.dispatchEvent(Object.assign(new Event('storage'), { key: changedKey, newValue: '过期的事件数据' }))
  }
  return { access, disk, tab, flush, notify, writes: () => writes, saved: () => JSON.parse(disk.get(key)) }
}

test('IndexedDB 事务创建失败后显示存储错误，并可重试保存原进度', async t => {
  const env = browser(t)
  const page = await env.tab()
  delete page.win.navigator.locks
  let canOpenTransaction = false
  let closed = 0
  const indexedDB = {
    open() {
      const open = { result: {
        close() { closed++ },
        transaction() {
          if (!canOpenTransaction) throw new Error('暂时无法启动事务')
          const tx = { objectStore: () => ({ get() {
            const request = {}
            queueMicrotask(() => {
              request.onsuccess()
              tx.oncomplete()
            })
            return request
          } }) }
          return tx
        }
      } }
      queueMicrotask(() => open.onsuccess())
      return open
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  t.after(() => previous ? Object.defineProperty(globalThis, 'indexedDB', previous) : delete globalThis.indexedDB)
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDB })

  page.setStatus('hr-01', 'done')
  await setImmediate()
  assert.equal(page.storageError.value, true)
  assert.equal(page.getProgress('hr-01').status, 'done')
  assert.equal(closed, 1)
  assert.equal(env.writes(), 0)

  canOpenTransaction = true
  page.retryStorage()
  await setImmediate()
  assert.equal(page.storageError.value, false)
  assert.equal(env.saved().progress['hr-01'].status, 'done')
  assert.equal(closed, 2)
})

test('错误、截断和不兼容的 JSON 均不会覆盖任何已保存记录，兼容旧章节备份', async t => {
  const env = browser(t)
  const page = await env.tab()
  page.setStatus('hr-01', 'done')
  await env.flush()
  const saved = env.disk.get(key)
  const valid = JSON.parse(page.exportState())
  const truncated = { ...valid }
  delete truncated.quiz
  for (const file of [
    {}, { unrelated: true }, { progress: {} }, { progress: { wrong: { status: 'done' } } },
    truncated, { progress: {}, mistakes: {}, quiz: {}, theme: 'dark' },
    { progress: {}, mistakes: {}, quiz: {}, version: 1 }, { progress: {}, mistakes: {}, quiz: {}, exportedAt: valid.exportedAt },
    { ...valid, app: 'different' }, { ...valid, version: 2 },
    { ...valid, examDate: '2026-02-30' }, { ...valid, mistakes: { bad: null } },
    { ...valid, progress: { 'hr-01': { status: 'done', reviews: ['false'] } } }
  ]) {
    assert.throws(() => page.importState(JSON.stringify(file)))
  }
  await env.flush()
  assert.equal(env.disk.get(key), saved)
  assert.equal(page.getProgress('hr-01').status, 'done')
  assert.equal(page.stateVersion.value, 0)
  page.importState(JSON.stringify({ progress: {
    'econ-02': { status: 'learning' },
    'econ-03': { status: 'learning', firstDate: '2026-12-01', reviews: [true, false] }
  } }))
  await env.flush()
  assert.deepEqual(env.saved().progress['econ-02'].reviews, [false, false, false])
  assert.deepEqual(env.saved().progress['econ-03'].reviews, [true, false, false])
  assert.equal(env.saved().progress['hr-01'], undefined)
  page.importState(JSON.stringify(valid))
  await env.flush()
  assert.equal(env.saved().progress['hr-01'].status, 'done')
})

test('旧版仅迁移一次，旧页回写不能覆盖新进度或恢复已清空的数据', async t => {
  const legacy = { progress: { 'hr-01': { status: 'done' } }, quiz: {}, mistakes: {} }
  const env = browser(t, legacy)
  const page = await env.tab()
  await env.flush()
  assert.equal(env.saved().progress['hr-01'].status, 'done')
  assert.deepEqual(JSON.parse(env.disk.get(legacyKey)), legacy)

  page.setStatus('econ-02', 'solid')
  await env.flush()
  legacy.progress['hr-03'] = { status: 'learning' }
  env.disk.set(legacyKey, JSON.stringify(legacy))
  env.notify(page, legacyKey)
  page.win.dispatchEvent(new Event('focus'))
  assert.equal(page.getProgress('econ-02').status, 'solid')
  assert.equal(page.getProgress('hr-03').status, 'todo')

  page.importState(page.exportState())
  await env.flush()
  assert.deepEqual(JSON.parse(env.disk.get(legacyKey)), legacy)
  page.resetState()
  await env.flush()
  assert.equal(env.disk.has(legacyKey), false)
  env.disk.set(legacyKey, JSON.stringify(legacy))
  env.notify(page, legacyKey)
  const reloaded = await env.tab()
  assert.deepEqual(reloaded.state.progress, {})
  assert.deepEqual(env.saved().progress, {})
  assert.deepEqual(JSON.parse(env.disk.get(legacyKey)), legacy)
})

test('清空途中旧存档删除失败，重开页面继续清理，并保留新版的空存档', async t => {
  const env = browser(t, { progress: { 'hr-01': { status: 'done' } } })
  const page = await env.tab()
  await env.flush()
  env.access.removable = false
  page.resetState()
  await env.flush()
  assert.equal(page.storageError.value, true)
  assert.equal(env.disk.has(legacyKey), true)
  assert.deepEqual(env.saved().progress, {})
  assert.equal(env.saved().clearLegacy, true)
  env.access.removable = true
  const reloaded = await env.tab()
  await env.flush()
  assert.equal(reloaded.storageError.value, false)
  assert.equal(env.disk.has(legacyKey), false)
  assert.equal(env.saved().clearLegacy, undefined)
  assert.deepEqual(reloaded.state.progress, {})
})

test('并发修改两章和同章两项打卡均保留，旧事件不会回写，跨页替换终止旧世代', async t => {
  const env = browser(t)
  const a = await env.tab(), b = await env.tab()
  a.setStatus('hr-01', 'done')
  a.toggleReview('hr-01', 0)
  b.setStatus('econ-02', 'learning')
  b.toggleReview('hr-01', 1)
  await env.flush()
  for (const page of [a, b]) env.notify(page)
  await env.flush()
  assert.equal(env.writes(), 2)
  assert.equal(a.getProgress('econ-02').status, 'learning')
  assert.deepEqual(b.getProgress('hr-01'), a.getProgress('hr-01'))
  assert.deepEqual(a.getProgress('hr-01').reviews, [true, true, false])
  assert.equal(a.stateVersion.value, 0)
  assert.equal(b.stateVersion.value, 0)

  a.resetState()
  b.setStatus('hr-03', 'solid')
  await env.flush()
  env.notify(b)
  assert.deepEqual(env.saved().progress, {})
  assert.equal(b.stateVersion.value, 1)
  assert.equal(a.stateVersion.value, 1)
  b.setStatus('hr-04', 'done')
  await env.flush()
  env.notify(a)
  assert.equal(a.getProgress('hr-04').status, 'done')
  assert.equal(a.stateVersion.value, 1)
})

test('首次读取受限仍可学习，恢复访问时合并旧记录，写满时可导出并重试', async t => {
  const env = browser(t, { progress: { 'hr-01': { status: 'done' } } })
  env.access.readable = false
  const page = await env.tab()
  page.setStatus('econ-02', 'learning')
  await env.flush()
  assert.equal(page.storageError.value, true)
  assert.equal(page.getProgress('econ-02').status, 'learning')
  env.access.readable = true
  page.win.dispatchEvent(new Event('focus'))
  await env.flush()
  assert.equal(env.saved().progress['hr-01'].status, 'done')
  assert.equal(env.saved().progress['econ-02'].status, 'learning')
  assert.equal(page.storageError.value, false)
  env.access.writable = false
  page.toggleReview('hr-01', 1)
  await env.flush()
  assert.equal(page.storageError.value, true)
  assert.deepEqual(env.saved().progress['hr-01'].reviews, [false, false, false])
  assert.deepEqual(JSON.parse(page.exportState()).progress['hr-01'].reviews, [false, true, false])
  env.access.writable = true
  page.retryStorage()
  await env.flush()
  assert.deepEqual(env.saved().progress['hr-01'].reviews, [false, true, false])
  assert.equal(page.storageError.value, false)
})

test('公开学习状态、进度记录和持久化信号保持深只读', async t => {
  const env = browser(t)
  const page = await env.tab()
  assert.ok(isReadonly(page.state))
  assert.ok(isReadonly(page.getProgress('hr-01').reviews))
  assert.ok(isReadonly(page.stateVersion))
  assert.ok(isReadonly(page.storageError))
  page.setStatus('hr-01', 'learning')
  page.toggleReview('hr-01', 0)
  await env.flush()
  assert.ok(isReadonly(page.state.progress['hr-01'].reviews))
  assert.ok(isReadonly(page.getProgress('hr-01').reviews))
  assert.deepEqual(env.saved().progress['hr-01'].reviews, [true, false, false])
})

test('同时练习同一题会累计错误次数，重做满分可跨页累计移出', async t => {
  const env = browser(t)
  const a = await env.tab(), b = await env.tab()
  const id = 'm2:econ-02-q01'
  gradeAnswer(a, 1)
  gradeAnswer(b, 1)
  await env.flush()
  for (const page of [a, b]) env.notify(page)
  assert.equal(a.state.mistakes[id].wrong, 2)
  gradeAnswer(a, 0)
  gradeAnswer(b, 0, 'mistakes')
  await env.flush()
  assert.equal(env.saved().mistakes[id], undefined)
})

test('并发重做移出旧错题时，另一页的新错误会保留并重新累计连对', async t => {
  const env = browser(t)
  const a = await env.tab()
  gradeAnswer(a, 1)
  gradeAnswer(a, 0)
  await env.flush()
  const b = await env.tab()
  const id = 'm2:econ-02-q01'
  assert.equal(b.state.mistakes[id].streak, 1)

  gradeAnswer(a, 1)
  assert.equal(gradeAnswer(b, 0, 'mistakes').removedFromMistakes, true)
  await env.flush()
  const { wrong, streak, lastMode } = env.saved().mistakes[id]
  assert.deepEqual({ wrong, streak, lastMode }, { wrong: 2, streak: 1, lastMode: 'mistakes' })
})

test('跨标签同时提交不同满分的试卷按得分率保留最佳，得分率相同采用当前成绩', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 30) })
  const env = browser(t)
  const a = await env.tab(), b = await env.tab()
  submitChapter(a, [single])
  submitChapter(b, [single, multi], [multi])
  await env.flush()
  assert.deepEqual(env.saved().quiz['econ-02'], { best: 1, bestTotal: 1, total: 3, last: 2, at: '2026-11-30' })

  for (const page of [a, b]) env.notify(page)
  submitChapter(a, [single, multi])
  submitChapter(b, [multi])
  await env.flush()
  assert.deepEqual(env.saved().quiz['econ-02'], { best: 2, bestTotal: 2, total: 2, last: 2, at: '2026-11-30' })
})
