import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyState } from '../.vitepress/theme/study-state.ts'
import { isValidMock, isValidWeek, mondayOf } from '../.vitepress/theme/journal-data.ts'
import {
  mockAnalysis, mockHistory, mockText, studySnapshot, weeklyMocks, weekName, weekText
} from '../.vitepress/theme/journal.ts'

const mock = {
  subject: 'hr', date: '2026-12-06', title: '第一套模拟卷', notes: '辨清适用条件',
  single: 52, multi: 35.5, cases: 26, minutes: 94
}
const week = { week: '2026-11-30', hours: 2.5, summary: '需求与供给', difficulty: '', next: '独立判断' }

test('模考限制对应科目的题型分数，区分半分和整数，拒绝异常备份', () => {
  assert.ok(isValidMock('paper-1', mock))
  assert.ok(isValidMock('paper-2', { ...mock, subject: 'econ', single: 70, multi: 70, cases: 0 }))
  for (const patch of [
    { subject: 'econ' }, { subject: 'other' }, { single: 60.5 }, { single: 17.5 },
    { multi: -1 }, { multi: 40.5 }, { multi: 3.25 }, { cases: 41 }, { cases: NaN },
    { minutes: 0 }, { minutes: 7.5 }, { minutes: Infinity }, { date: '2026-02-29' },
    { title: '   ' }, { title: '卷'.repeat(81) }, { notes: '题'.repeat(1001) }, { extra: true }
  ]) assert.equal(isValidMock('paper-1', { ...mock, ...patch }), false, JSON.stringify(patch))
  for (const id of ['__proto__', 'prototype', 'toString', 'constructor', '']) {
    assert.equal(isValidMock(id, mock), false)
  }
  assert.equal(isValidMock('x', null), false)
})

test('按题型得分率选练习，超时单独提醒，满分时不虚构薄弱点', () => {
  const result = mockAnalysis(mock)
  assert.equal(result.total, 113.5)
  assert.match(result.advice, /先练案例分析/)
  assert.match(result.advice, /超时 4 分钟/)
  const basic = mockAnalysis({ ...mock, subject: 'econ', single: 60, multi: 30, cases: 0, minutes: 90 })
  assert.doesNotMatch(basic.advice + basic.detail, /案例|超时/)
  assert.match(basic.advice, /先练多选/)
  // 单选丢 12 分，多选丢 10 分。满分不同，多选得分率更低。
  assert.match(mockAnalysis({ ...mock, single: 48, multi: 30, cases: 40 }).advice, /先练多选/)
  assert.doesNotMatch(mockAnalysis({ ...mock, single: 60, multi: 40, cases: 40 }).advice, /先练/)
})

test('周一为起点，归档按 ISO 周，跨年和闰日不受时区影响', () => {
  assert.equal(mondayOf('2027-01-03'), '2026-12-28')
  assert.equal(weekName('2026-12-28'), '2026-W53')
  assert.equal(weekName('2024-12-30'), '2025-W01')
  assert.equal(mondayOf('2024-02-29'), '2024-02-26')
  assert.ok(isValidWeek(week.week, week))
  assert.ok(isValidWeek(week.week, { ...week, hours: 0 }))
  assert.equal(isValidWeek(week.week, { ...week, hours: 0, summary: '', next: ' ' }), false)
  assert.equal(isValidWeek('2026-12-01', { ...week, week: '2026-12-01' }), false)
  assert.equal(isValidWeek('2026-12-07', week), false)
  for (const patch of [{ hours: -1 }, { hours: 170 }, { summary: {} }, { next: '题'.repeat(1001) }, { extra: true }]) {
    assert.equal(isValidWeek(week.week, { ...week, ...patch }), false)
  }
})

test('周复盘只导出周一到周日的模考，保留同一天多套卷和原文换行', () => {
  const records = {
    last: { ...mock, date: '2026-11-29', title: '上周试卷' },
    first: { ...mock, date: week.week, title: '本周一' },
    sunday: mock,
    same: { ...mock, title: '周日第二套' },
    next: { ...mock, date: '2026-12-07', title: '下周试卷' }
  }
  const history = mockHistory(records)
  assert.deepEqual(weeklyMocks(history, week.week).map(item => item.id), ['same', 'sunday', 'first'])
  assert.match(mockText(history), /113.5\/140 分，94 分钟/)
  const report = weekText({ ...week, difficulty: '整理错因\n<aside>手记</aside>' }, history)
  assert.match(report, /2026-11-30 至 2026-12-06/)
  assert.match(report, /整理错因\n    <aside>手记/)
  assert.match(report, /第一套模拟卷/)
  assert.doesNotMatch(report, /上周试卷|下周试卷/)
  assert.doesNotMatch(weekText(week, []), /模考/)
})

test('只统计在库错题、最近一次自测与标记再练的卡片，不把旧记录当作当前错题', () => {
  const state = emptyState()
  assert.deepEqual(studySnapshot(state, []), { recent: [], errors: [], cards: [] })
  const rec = { addedAt: '2026-09-08', chapter: 'hr-01', wrong: 1, streak: 0 }
  state.mistakes = {
    'm2:hr-01-q01': rec,
    'm2:hr-01-q02': { ...rec, wrong: 3, reason: '概念混淆' },
    'hr-01-q03': { ...rec, wrong: 5 }
  }
  const quiz = { at: '2026-11-22', best: 20, last: 15, total: 20 }
  state.quiz = { 'hr-01': quiz, 'econ-01': { ...quiz, at: '2026-11-24' } }
  state.ratings = {
    'hr-01:1': { at: '2026-11-25', level: 'again' },
    'hr-01:2': { at: '2026-11-25', level: 'known' },
    'econ-01:1': { at: '2026-11-25', level: 'unsure' }
  }
  const snapshot = studySnapshot(state, [
    { key: 'hr-01-q01', chapter: 'hr-01' }, { key: 'hr-01-q02', chapter: 'hr-01' }
  ])
  assert.deepEqual(snapshot.recent.map(item => item.chapter.id), ['econ-01', 'hr-01'])
  assert.equal(snapshot.recent[0].quiz.last, 15)
  assert.equal(snapshot.errors.length, 2)
  assert.equal(snapshot.errors[0].mistake.reason, '概念混淆')
  assert.deepEqual(snapshot.cards.map(item => [item.chapter.id, item.count]), [['hr-01', 1]])
})
