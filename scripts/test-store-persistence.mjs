// 多个独立模块模拟同源标签页，控制浏览器锁与 storage 事件的先后顺序。
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { isReadonly, nextTick } from 'vue'
import { createQuizRound, selectOptionInRound } from '../.vitepress/theme/quiz-session.ts'
import { chapters } from '../.vitepress/data/chapters.ts'
import { reviewSection, sectionRevisits, validBookmark } from '../.vitepress/theme/study.ts'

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

const mock = {
  date: '2026-12-08', subject: 'hr', title: '模拟卷一',
  single: 46, multi: 24.5, cases: 27, minutes: 86, notes: '复习案例中的时限'
}
const week = {
  week: '2026-12-07', hours: 4.5, summary: '做完一套卷', difficulty: '记混了天数', next: '重做两题'
}

test('首答不启动学习，重答保留首答日和对错，记下小节不降级，待练预约按本地日期跨年', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 31, 23, 59) })
  const env = browser(t)
  const page = await env.tab()
  const id = 'hr-07'
  page.addEvidence(id, 'open', 'wrong')
  page.addEvidence(id, 'recall', 'unsure')
  page.rateCard('hr-07:1', 'again')
  page.setRevisit(id, 1, true)
  await env.flush()
  assert.equal(page.getProgress(id).status, 'todo')
  assert.equal(page.getProgress(id).firstDate, undefined)
  assert.deepEqual(env.saved().ratings['hr-07:1'], { at: '2026-12-31', level: 'again' })
  assert.equal(env.saved().revisit['hr-07:1'], '2027-01-01')
  page.saveSection(id, 2)
  assert.equal(page.getProgress(id).status, 'learning')
  page.setStatus(id, 'solid')
  t.mock.timers.tick(120_000)
  page.addEvidence(id, 'open', 'correct')
  page.addEvidence(id, 'recall', 'recalled')
  page.saveSection(id, 2)
  page.saveSection(id, 1)
  page.setRevisit(id, 1, false)
  await env.flush()
  const reloaded = await env.tab()
  const rec = reloaded.getProgress(id)
  assert.equal(rec.status, 'solid')
  assert.equal(rec.firstDate, '2026-12-31')
  assert.deepEqual(rec.studied, [1, 2])
  assert.deepEqual(rec.bookmark, { section: 1, at: Date.now() })
  assert.deepEqual(rec.evidence.open, { at: '2027-01-01', result: 'correct', firstAt: '2026-12-31', firstCorrect: false })
  assert.deepEqual(rec.evidence.recall, { at: '2027-01-01', result: 'recalled' })
  assert.ok(isReadonly(rec.evidence.open))
  assert.deepEqual(reloaded.state.revisit, {})
  assert.equal(reloaded.state.ratings['hr-07:1'].level, 'again')
})

test('同章两页的标记、节号、最近书签和不同练习合并，同题保留先写入的独立首答', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11) })
  const env = browser(t)
  const a = await env.tab(), b = await env.tab()
  const id = 'hr-07'
  a.saveSection(id, 2)
  a.setStatus(id, 'done')
  a.addEvidence(id, 'variant', 'wrong')
  a.addEvidence(id, 'open', 'correct')
  a.setRevisit(id, 1, true)
  a.rateCard('hr-07:1', 'known')
  t.mock.timers.tick(500)
  b.saveSection(id, 1)
  b.addEvidence(id, 'variant', 'correct')
  b.addEvidence(id, 'transfer', 'wrong')
  b.setRevisit(id, 2, true)
  b.rateCard('hr-07:2', 'unsure')
  await env.flush()
  env.notify(a)
  const rec = a.getProgress(id)
  assert.equal(rec.status, 'done')
  assert.deepEqual(rec.studied, [1, 2])
  assert.deepEqual(rec.bookmark, { section: 1, at: Date.now() })
  assert.deepEqual(rec.evidence.variant, { at: '2026-12-11', result: 'correct', firstAt: '2026-12-11', firstCorrect: false })
  assert.equal(rec.evidence.open.firstCorrect, true)
  assert.equal(rec.evidence.transfer.firstCorrect, false)
  assert.deepEqual(a.state.revisit, { 'hr-07:1': '2026-12-12', 'hr-07:2': '2026-12-12' })
  assert.deepEqual(Object.keys(a.state.ratings).sort(), ['hr-07:1', 'hr-07:2'])
  // 相同毫秒内另一个标签修改书签，本页只打卡，不能把书签改回去。
  b.saveSection(id, 3)
  a.toggleReview(id, 0)
  await env.flush()
  assert.equal(env.saved().progress[id].bookmark.section, 3)
  assert.deepEqual(env.saved().progress[id].studied, [1, 2, 3])
})

test('并发修改错因不影响连对和错题模式，不恢复已移出的题', async t => {
  const env = browser(t)
  const a = await env.tab()
  const id = 'm2:econ-02-q01'
  gradeAnswer(a, 1)
  await env.flush()
  const b = await env.tab()
  gradeAnswer(a, 0, 'mistakes')
  b.setMistakeReason(id, '审题失误')
  await env.flush()
  env.notify(a)
  assert.equal(a.state.mistakes[id].streak, 1)
  assert.equal(a.state.mistakes[id].lastMode, 'mistakes')
  assert.equal(a.state.mistakes[id].reason, '审题失误')
  gradeAnswer(a, 1)
  await env.flush()
  env.notify(b)
  assert.equal(b.state.mistakes[id].reason, '审题失误')
  a.setMistakeReason(id, '')
  gradeAnswer(b, 1)
  await env.flush()
  assert.equal(env.saved().mistakes[id].wrong, 3)
  assert.equal(env.saved().mistakes[id].reason, undefined)
  a.removeMistake(id)
  b.setMistakeReason(id, '概念混淆')
  await env.flush()
  assert.equal(env.saved().mistakes[id], undefined)
})

test('延后写入时，首答取最早一次，最近答题和速记卡自评保留较新一次', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 9) })
  const env = browser(t)
  const offline = await env.tab(), online = await env.tab()
  env.access.writable = false
  offline.saveSection('hr-07', 1)
  offline.addEvidence('hr-07', 'open', 'wrong')
  offline.rateCard('hr-07:1', 'again')
  await env.flush()
  assert.equal(offline.storageError.value, true)
  env.access.writable = true
  t.mock.timers.tick(86_400_000)
  online.saveSection('hr-07', 2)
  online.addEvidence('hr-07', 'open', 'correct')
  online.rateCard('hr-07:1', 'known')
  await env.flush()
  t.mock.timers.tick(86_400_000)
  offline.addEvidence('hr-07', 'open', 'correct')
  await env.flush()
  const rec = env.saved().progress['hr-07']
  assert.equal(rec.firstDate, '2026-12-09')
  assert.equal(rec.bookmark.section, 2)
  assert.deepEqual(rec.evidence.open, { at: '2026-12-11', result: 'correct', firstAt: '2026-12-09', firstCorrect: false })
  assert.equal(env.saved().ratings['hr-07:1'].level, 'known')
})

test('跨页编辑同一份模考或周复盘时合并不同字段，不让过期编辑恢复已删除的记录', async t => {
  const env = browser(t)
  const a = await env.tab()
  a.setMock('exam', mock)
  a.setWeek(week.week, week)
  await env.flush()
  const b = await env.tab()
  a.setMock('exam', { ...mock, minutes: 78 })
  b.setMock('exam', { ...mock, notes: '重练多选' })
  a.setWeek(week.week, { ...week, summary: '练了两次' })
  b.setWeek(week.week, { ...week, hours: 6 })
  await env.flush()
  env.notify(a)
  assert.deepEqual(a.state.mocks.exam, { ...mock, minutes: 78, notes: '重练多选' })
  assert.deepEqual(a.state.weeks[week.week], { ...week, summary: '练了两次', hours: 6 })
  a.setMock('exam', undefined)
  a.setWeek(week.week, undefined)
  b.setMock('exam', { ...mock, minutes: 80 })
  b.setWeek(week.week, { ...week, hours: 8 })
  await env.flush()
  assert.deepEqual(env.saved().mocks, {})
  assert.deepEqual(env.saved().weeks, {})
})

test('多个标签页的模考和周复盘可独立增删，旧备份替换与清空不残留新增数据', async t => {
  const env = browser(t)
  const a = await env.tab(), b = await env.tab()
  const otherWeek = { ...week, week: '2026-12-14' }
  assert.ok(a.setMock('exam1', mock))
  assert.ok(a.setWeek(week.week, week))
  assert.ok(b.setMock('exam2', { ...mock, title: '模拟卷二' }))
  assert.ok(b.setWeek(otherWeek.week, otherWeek))
  b.rateCard('hr-07:1', 'known')
  b.setRevisit('hr-07', 1, true)
  b.saveSection('hr-07', 2)
  b.addEvidence('hr-07', 'open', 'correct')
  await env.flush()
  env.notify(a)
  assert.deepEqual(a.state.mocks.exam1, mock)
  assert.equal(a.state.mocks.exam2.title, '模拟卷二')
  assert.deepEqual(a.state.weeks, { [week.week]: week, [otherWeek.week]: otherWeek })
  a.setWeek(otherWeek.week, undefined)
  b.setMock('exam2', undefined)
  await env.flush()
  env.notify(a)
  const backup = a.exportState()
  assert.deepEqual(JSON.parse(backup).mocks, { exam1: mock })
  assert.deepEqual(JSON.parse(backup).weeks, { [week.week]: week })
  a.importState(JSON.stringify({ progress: { 'hr-07': { status: 'learning' } } }))
  b.rateCard('hr-07:2', 'again')
  await env.flush()
  env.notify(b)
  for (const domain of ['ratings', 'revisit', 'weeks', 'mocks']) {
    assert.deepEqual(a.state[domain], {})
    assert.deepEqual(b.state[domain], {})
    assert.deepEqual(env.saved()[domain], {})
  }
  assert.deepEqual(a.getProgress('hr-07'), { status: 'learning', reviews: [false, false, false] })
  a.importState(backup)
  await env.flush()
  const reloaded = await env.tab()
  for (const domain of ['progress', 'ratings', 'revisit', 'weeks', 'mocks']) {
    assert.deepEqual(reloaded.state[domain], JSON.parse(backup)[domain])
  }
  reloaded.resetState()
  await env.flush()
  for (const domain of ['progress', 'ratings', 'revisit', 'weeks', 'mocks']) assert.deepEqual(env.saved()[domain], {})
})

test('拒绝无效的节号、答题记录、自评、错因和复盘备份，保留旧记录', async t => {
  const env = browser(t)
  const page = await env.tab()
  page.setStatus('hr-01', 'solid')
  await env.flush()
  const original = env.disk.get(key)
  const valid = JSON.parse(page.exportState())
  const progress = fields => ({ progress: { 'hr-07': { status: 'learning', ...fields } } })
  const check = { at: '2026-12-12', result: 'correct' }
  for (const data of [
    progress({ bookmark: { section: 0, at: 10 } }),
    progress({ bookmark: { section: 1, at: -1 } }),
    progress({ studied: [1, 1] }), progress({ studied: [1.5] }),
    progress({ evidence: { other: check } }),
    progress({ evidence: { variant: { ...check, result: 'unknown' } } }),
    progress({ evidence: { variant: { ...check, firstCorrect: 'false' } } }),
    progress({ evidence: { open: { ...check, firstAt: '2026-02-30' } } }),
    { ratings: { 'hr-07:0': { at: check.at, level: 'known' } } },
    { ratings: { 'hr-07:1': { at: check.at, level: 'unknown' } } },
    { revisit: { 'hr-07:2': '2026-02-30' } },
    { revisit: { 'hr-99:1': check.at } },
    { mistakes: { bad: { chapter: 'hr-01', addedAt: check.at, wrong: 1, streak: 0, reason: [] } } },
    { mocks: { exam1: { ...mock, single: 98 } } },
    { weeks: { '2026-12-14': week } }
  ]) assert.throws(() => page.importState(JSON.stringify({ ...valid, ...data })))
  page.saveSection('hr-07', 0)
  page.saveSection('hr-07', 999)
  page.setRevisit('hr-07', -1, true)
  page.addEvidence('unknown', 'open', 'correct')
  page.rateCard('hr-07:0', 'again')
  assert.equal(page.setMock('exam', { ...mock, single: -1 }), false)
  assert.equal(page.setWeek(week.week, { ...week, hours: 500 }), false)
  await env.flush()
  assert.equal(env.disk.get(key), original)
  assert.equal(page.stateVersion.value, 0)
})

test('教材改版导致书签和待练节号超出目录时，保留原存档并回退到有效小节', async t => {
  const chapter = chapters.find(item => item.id === 'hr-07')
  const env = browser(t)
  const page = await env.tab()
  const legacy = {
    progress: {
      'hr-01': { status: 'done' },
      'hr-07': { status: 'learning', bookmark: { section: 99, at: 1000 }, studied: [2, 99] }
    },
    quiz: {}, mistakes: {}, revisit: { 'hr-07:99': '2026-12-20', 'hr-07:2': '2026-12-21' }
  }
  page.importState(JSON.stringify(legacy))
  await env.flush()
  const rec = page.getProgress(chapter.id)
  assert.equal(validBookmark(chapter, rec), undefined)
  assert.equal(reviewSection(chapter, rec, 1), 2)
  assert.deepEqual(sectionRevisits(page.state.revisit).map(item => item.section), [2])
  assert.equal(page.getProgress('hr-01').status, 'done')
  assert.deepEqual(JSON.parse(page.exportState()).progress['hr-07'].bookmark, legacy.progress['hr-07'].bookmark)
})
