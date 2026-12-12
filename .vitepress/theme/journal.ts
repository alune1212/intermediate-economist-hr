import { chapters, subjects } from '../data/chapters.ts'
import { addDays, diffCalendarDays } from './calendar.ts'
import { mockLimits, mondayOf } from './journal-data.ts'
import { mistakeKey } from './mistake-identity.ts'
import type { Unit } from './quiz-core.ts'
import type { MockRecord, State, WeeklyRecord } from './study-state.ts'

const scoreTypes = [
  { key: 'single', name: '单选', task: '重做一道单选错题，说出最容易混淆的选项错在哪个条件。' },
  { key: 'multi', name: '多选', task: '找一道少选或错选的题，逐项写出判断依据，再核对答案。' },
  { key: 'cases', name: '案例分析', task: '圈出案例里的主体、时间和条件，再把每一问对应到材料原句。' }
] as const

export function mockAnalysis(record: MockRecord) {
  const limits = mockLimits[record.subject]
  const scores = scoreTypes.filter(type => limits[type.key] > 0).map(type => ({
    ...type, points: record[type.key], max: limits[type.key]
  }))
  const total = scores.reduce((sum, item) => sum + item.points, 0)
  const weakest = scores.reduce((a, b) => a.points * b.max <= b.points * a.max ? a : b)
  const advice = total === 140
    ? '这套卷拿了满分。隔天换一套卷，检验能否独立判断。'
    : `先练${weakest.name}（${weakest.points}/${weakest.max} 分）。${weakest.task}`
  const overtime = record.minutes - 90
  return {
    total,
    detail: scores.map(s => `${s.name} ${s.points}/${s.max}`).join('，'),
    advice: overtime > 0 ? `超时 ${overtime} 分钟。下次先跳过拿不准的题，最后回看。${advice}` : advice
  }
}

export function mockHistory(records: State['mocks']) {
  // 同一天可能做几套卷，后录入的在前。
  return Object.entries(records ?? {}).reverse()
    .sort(([, a], [, b]) => b.date.localeCompare(a.date))
    .map(([id, record]) => ({ id, record, ...mockAnalysis(record) }))
}

type MockHistory = ReturnType<typeof mockHistory>

export function weeklyMocks(history: MockHistory, week: string) {
  const end = addDays(week, 6)
  return history.filter(({ record }) => record.date >= week && record.date <= end)
}

export function mockText(history: MockHistory) {
  return history.map(({ record, total, detail, advice }) => [
    `${record.date}  ${subjects[record.subject].short}  ${record.title}`,
    `${total}/140 分，${record.minutes} 分钟。 ${detail}`,
    record.notes,
    `下次练习  ${advice}`
  ].filter(Boolean).join('\n')).join('\n\n')
}

// ISO 周所属年份以周四为准，跨年时沿用周复盘模板的文件命名。
export function weekName(monday: string): string {
  const year = addDays(monday, 3).slice(0, 4)
  const first = mondayOf(`${year}-01-04`)
  return `${year}-W${String(1 + diffCalendarDays(monday, first) / 7).padStart(2, '0')}`
}

export function weekText(record: WeeklyRecord, history: MockHistory) {
  const { week, hours, summary, difficulty, next } = record
  const mocks = weeklyMocks(history, week)
  // 手填内容以缩进文本块写入 Markdown，保留换行，避免把输入当成 HTML。
  const block = (content: string) => (content.trim() || '待填写').split(/\r\n?|\n/).map(line => '    ' + line).join('\n')
  return [
    `# ${weekName(week)} 学习周复盘`,
    `${week} 至 ${addDays(week, 6)}，学习 ${hours} 小时`,
    '## 本周完成了什么', block(summary),
    '## 上次为什么错，这次如何判断', block(difficulty),
    '## 下周练哪一题', block(next),
    ...(mocks.length ? ['## 本周模考', block(mockText(mocks))] : [])
  ].join('\n\n') + '\n'
}

export function studySnapshot(state: State, matched: readonly Pick<Unit, 'key' | 'chapter' | 'point'>[]) {
  const recent = chapters.flatMap(chapter => {
    const quiz = state.quiz[chapter.id]
    return quiz ? [{ chapter, quiz }] : []
  }).sort((a, b) => b.quiz.at.localeCompare(a.quiz.at)).slice(0, 3)

  const errors = matched.flatMap(unit => {
    const mistake = state.mistakes[mistakeKey(unit)]
    const chapter = chapters.find(c => c.id === unit.chapter)
    return chapter && mistake?.chapter === unit.chapter ? [{ chapter, mistake, point: unit.point }] : []
  }).sort((a, b) => b.mistake.wrong - a.mistake.wrong || b.mistake.addedAt.localeCompare(a.mistake.addedAt))

  const ratings = Object.entries(state.ratings ?? {})
  const cards = chapters.flatMap(chapter => {
    const keys = ratings.filter(([key, rating]) => key.startsWith(chapter.id + ':') && rating.level === 'again')
    return keys.length ? [{ chapter, count: keys.length, first: keys[0][0].split(':')[1] }] : []
  }).sort((a, b) => b.count - a.count)

  return { recent, errors, cards }
}
