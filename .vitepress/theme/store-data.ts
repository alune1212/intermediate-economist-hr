// 先校验完整备份，再把当前标签页实际改动的记录合并到最新存档。
import { chapters } from '../data/chapters.ts'
import { REVIEW_DAYS } from '../data/plan.ts'
import { isCalendarDate } from './calendar.ts'
import { isValidMock, isValidWeek } from './journal-data.ts'
import { migrateMistakes } from './mistake-identity.ts'
import {
  CARD_LEVELS, DEFAULT_QUIZ_DISPLAY_MODE, DEFAULT_READING_MODE, DEFAULT_STATUS,
  EVIDENCE_KEYS, EVIDENCE_RESULTS,
  QUIZ_DISPLAY_MODES, QUIZ_ROUND_MODES, READING_MODES, STATUSES,
  isCompleted, keepBestQuizScore, reviewFlags, shouldRemoveMistake,
  type CardRating, type EvidenceRec, type MockRecord, type WeeklyRecord,
  type State, type ProgressRec, type QuizRec, type MistakeRec
} from './study-state.ts'

export const APP_ID = 'intermediate-economist-hr'
const sectionCounts = new Map(chapters.map(chapter => [chapter.id, chapter.sections.length]))

function invalid(): never {
  throw new Error('学习备份格式无效或版本不受支持')
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function oneOf<T>(options: readonly T[], value: unknown): value is T {
  return options.some(option => option === value)
}

function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function records<T>(value: unknown, read: (item: Record<string, unknown>, id: string) => T): Record<string, T> {
  if (value === undefined) return {}
  return Object.fromEntries(Object.entries(object(value)).map(([id, item]) => {
    if (!id || id in Object.prototype) invalid()
    return [id, read(object(item), id)]
  }))
}

function positiveInteger(value: unknown): value is number {
  return number(value) && Number.isSafeInteger(value) && value > 0
}

export function validSection(id: string, section: number): boolean {
  return positiveInteger(section) && section <= (sectionCounts.get(id) ?? 0)
}

export function validChapter(id: string): boolean {
  return sectionCounts.has(id)
}

export function validStudyKey(key: string): boolean {
  const match = /^([^:]+):([1-9]\d*)$/.exec(key)
  return !!match && validChapter(match[1]) && Number.isSafeInteger(Number(match[2]))
}

export function validReason(reason: unknown): reason is string {
  return typeof reason === 'string' && reason.length <= 40 && !!reason.trim() && !/[\r\n]/.test(reason)
}

function rating(item: Record<string, unknown>, key: string): CardRating {
  const { at, level } = item
  if (!validStudyKey(key) || !isCalendarDate(at) || !oneOf(CARD_LEVELS, level)) invalid()
  return { at, level }
}

function revisitDates(value: unknown): Record<string, string> {
  if (value === undefined) return {}
  return Object.fromEntries(Object.entries(object(value)).map(([key, date]) => {
    if (!validStudyKey(key) || !isCalendarDate(date)) invalid()
    return [key, date]
  }))
}

function evidence(item: Record<string, unknown>, key: string): EvidenceRec {
  const { at, result, firstCorrect, firstAt } = item
  if (!oneOf(EVIDENCE_KEYS, key) || !isCalendarDate(at) || !oneOf(EVIDENCE_RESULTS, result)) invalid()
  if (firstCorrect !== undefined && typeof firstCorrect !== 'boolean') invalid()
  if (firstAt !== undefined && !isCalendarDate(firstAt)) invalid()
  return { at, result, ...(firstCorrect !== undefined && { firstCorrect }), ...(firstAt && { firstAt }) }
}

function progress(item: Record<string, unknown>, id: string): ProgressRec {
  const { status, firstDate, reviews, bookmark, studied } = item
  if (!oneOf(STATUSES, status)) invalid()
  if (firstDate !== undefined && !isCalendarDate(firstDate)) invalid()
  if (reviews !== undefined && (!Array.isArray(reviews) || reviews.length > REVIEW_DAYS.length || !reviews.every(v => typeof v === 'boolean'))) invalid()
  const rec: ProgressRec = { status, reviews: reviewFlags(reviews), ...(firstDate && { firstDate }) }
  if (!validChapter(id) && (bookmark !== undefined || studied !== undefined || item.evidence !== undefined)) invalid()
  // 教材改版可能增减小节，保留旧版节号，继续阅读时再与当前目录匹配。
  if (bookmark !== undefined) {
    const { section, at } = object(bookmark)
    if (!positiveInteger(section) || !number(at) || !Number.isSafeInteger(at)) invalid()
    rec.bookmark = { section, at }
  }
  if (studied !== undefined) {
    if (!Array.isArray(studied) || !studied.every(positiveInteger) || new Set(studied).size !== studied.length) invalid()
    rec.studied = studied
  }
  if (item.evidence !== undefined) rec.evidence = records(item.evidence, evidence)
  return rec
}

function mistake(item: Record<string, unknown>): MistakeRec {
  const { chapter, addedAt, wrong, streak, lastMode, reason } = item
  if (typeof chapter !== 'string' || !chapter || !isCalendarDate(addedAt) ||
    !number(wrong) || !Number.isInteger(wrong) || !number(streak) || !Number.isInteger(streak)) invalid()
  if (lastMode !== undefined && !oneOf(QUIZ_ROUND_MODES, lastMode)) invalid()
  if (reason !== undefined && !validReason(reason)) invalid()
  return { chapter, addedAt, wrong, streak, ...(lastMode && { lastMode }), ...(reason && { reason }) }
}

function quiz(item: Record<string, unknown>): QuizRec {
  const { best, bestTotal, total, last, at } = item
  if (!number(total) || !total || !number(last) || last > total || !number(best) || !isCalendarDate(at)) invalid()
  if (bestTotal !== undefined && (!number(bestTotal) || !bestTotal || best > bestTotal)) invalid()
  // 旧版可能把不同满分的成绩拼在一起；此时最近一轮是唯一分母可核实的成绩。
  return { best: bestTotal === undefined && best > total ? last : best, total, last, at, ...(bestTotal !== undefined && { bestTotal }) }
}

function validateBackup(value: Record<string, unknown>) {
  const complete = ['progress', 'mistakes', 'quiz'].every(key => Object.hasOwn(value, key))
  const branded = ['app', 'version', 'exportedAt'].some(key => Object.hasOwn(value, key))
  if (branded) {
    if (!complete || value.app !== APP_ID || value.version !== 1) invalid()
    if (value.exportedAt !== undefined && (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt)))) invalid()
    return
  }
  if (complete) {
    const fields = ['progress', 'mistakes', 'quiz', 'ratings', 'revisit', 'mocks', 'weeks',
      'examDate', 'readingMode', 'quizMode', 'generation', 'clearLegacy']
    if (!Object.keys(value).every(key => fields.includes(key))) invalid()
    return
  }
  // 兼容仅含有效章节进度的旧格式，空对象不能用来清空学习记录。
  if (Object.keys(value).length !== 1 || !Object.hasOwn(value, 'progress')) invalid()
  const ids = Object.keys(object(value.progress))
  if (!ids.length || !ids.every(validChapter)) invalid()
}

export function decodeState(raw: string, importing = false): { data: State; generation: string; clearLegacy: boolean } {
  const value = object(JSON.parse(raw))
  if (importing) validateBackup(value)
  if (value.generation !== undefined && typeof value.generation !== 'string') invalid()
  const { examDate, readingMode, quizMode } = value
  if (examDate !== undefined && !isCalendarDate(examDate)) invalid()
  if (readingMode !== undefined && !oneOf(READING_MODES, readingMode)) invalid()
  if (quizMode !== undefined && !oneOf(QUIZ_DISPLAY_MODES, quizMode)) invalid()
  return {
    data: {
      progress: records(value.progress, progress),
      mistakes: migrateMistakes(records(value.mistakes, mistake), typeof value.exportedAt === 'string' ? value.exportedAt : undefined),
      quiz: records(value.quiz, quiz),
      ratings: records(value.ratings, rating),
      revisit: revisitDates(value.revisit),
      mocks: records(value.mocks, (item, id) => isValidMock(id, item) ? item : invalid()),
      weeks: records(value.weeks, (item, id) => isValidWeek(id, item) ? item : invalid()),
      examDate,
      readingMode: readingMode ?? DEFAULT_READING_MODE,
      quizMode: quizMode ?? DEFAULT_QUIZ_DISPLAY_MODE
    },
    generation: typeof value.generation === 'string' ? value.generation : '',
    clearLegacy: value.clearLegacy === true
  }
}

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  return Object.keys(left).every(key => same(left[key], right[key])) &&
    Object.keys(right).every(key => right[key] === undefined || Object.hasOwn(left, key))
}

type Conflict<T> = (base: T | undefined, local: T | undefined, disk: T | undefined) => T | undefined

function mergeRecords<T>(base: Record<string, T>, local: Record<string, T>, disk: Record<string, T>,
  resolve: Conflict<T> = (_, local) => local): Record<string, T> {
  const result = { ...disk }
  for (const id of new Set([...Object.keys(base), ...Object.keys(local)])) {
    if (same(base[id], local[id])) continue
    const value = same(base[id], disk[id]) ? local[id] : resolve(base[id], local[id], disk[id])
    if (value === undefined) delete result[id]
    else result[id] = value
  }
  return result
}

function firstAnswer(entry?: EvidenceRec) {
  if (!entry || (entry.firstCorrect === undefined && entry.result !== 'correct' && entry.result !== 'wrong')) return
  return { firstCorrect: entry.firstCorrect ?? (entry.result === 'correct'), firstAt: entry.firstAt ?? entry.at }
}

export function recordEvidence(previous: EvidenceRec | undefined, latest: EvidenceRec): EvidenceRec {
  return { ...latest, ...(firstAnswer(previous) ?? firstAnswer(latest)) }
}

const mergeEvidence: Conflict<EvidenceRec> = (_, local, disk) => {
  if (!local || !disk) return local
  // 写入失败后可能隔天再同步。首答和最近结果分别比较日期，同日按写入顺序。
  const diskFirst = firstAnswer(disk)
  const localFirst = firstAnswer(local)
  const first = !diskFirst || (localFirst && localFirst.firstAt < diskFirst.firstAt) ? localFirst : diskFirst
  return { ...(local.at < disk.at ? disk : local), ...first }
}

const mergeProgress: Conflict<ProgressRec> = (base, local, disk) => {
  if (!local || !disk) return local
  const previousStatus = base?.status ?? DEFAULT_STATUS
  const started = previousStatus === DEFAULT_STATUS && local.status === 'learning'
  const result: ProgressRec = {
    status: local.status === previousStatus || (started && isCompleted(disk.status)) ? disk.status : local.status,
    reviews: local.reviews.map((yes, i) => yes !== (base?.reviews[i] ?? false) ? yes : disk.reviews[i]),
    firstDate: local.firstDate && (!disk.firstDate || local.firstDate < disk.firstDate) ? local.firstDate : disk.firstDate
  }
  if (disk.bookmark || local.bookmark) {
    const localNewer = !same(base?.bookmark, local.bookmark) && (local.bookmark?.at ?? -1) >= (disk.bookmark?.at ?? -1)
    result.bookmark = localNewer ? local.bookmark : disk.bookmark
  }
  if (disk.studied || local.studied) {
    result.studied = [...new Set([...(disk.studied ?? []), ...(local.studied ?? [])])].sort((a, b) => a - b)
  }
  if (disk.evidence || local.evidence) {
    result.evidence = mergeRecords(base?.evidence ?? {}, local.evidence ?? {}, disk.evidence ?? {}, mergeEvidence)
  }
  return result
}

const mergeQuiz: Conflict<QuizRec> = (_, local, disk) => local && keepBestQuizScore(local, disk)

const mergeRating: Conflict<CardRating> = (_, local, disk) =>
  local && disk && local.at < disk.at ? disk : local

function mergeJournal<T extends MockRecord | WeeklyRecord>(base?: T, local?: T, disk?: T): T | undefined {
  // 过期的编辑不能恢复另一页已删除的记录，也不应覆盖另一页改动的其他字段。
  if (!local || !disk) return undefined
  if (!base) return local
  if ('subject' in local && 'subject' in disk && local.subject !== disk.subject) return local
  const merged = { ...disk }
  for (const key in local) {
    if (local[key] !== base[key]) merged[key] = local[key]
  }
  // 两页各自清空一个字段后，合并结果可能变成无效的空白周复盘。
  return 'week' in merged && !isValidWeek(merged.week, merged) ? local : merged
}

const mergeMistake: Conflict<MistakeRec> = (base, local, disk) => {
  if (!local) {
    // 本页按旧的连对次数移出题目，但另一页已答错；本次满分只能重新累计一次。
    if (base && disk && disk.wrong > base.wrong && disk.streak === 0) return { ...disk, streak: 1, lastMode: 'mistakes' }
    return undefined
  }
  const moreWrong = local.wrong - (base?.wrong ?? 0)
  if (!disk) return moreWrong > 0 ? { ...local, wrong: moreWrong } : undefined
  const reason = local.reason !== base?.reason ? local.reason : disk.reason
  // 只修改错因时，不能把另一页最新一轮的模式或连对次数一并改回去。
  if (!moreWrong && local.streak === base?.streak) return { ...disk, reason }
  const streak = moreWrong > 0 ? local.streak : disk.streak + local.streak - (base?.streak ?? 0)
  if (shouldRemoveMistake(local.lastMode, streak)) return undefined
  return { ...local, reason, wrong: disk.wrong + moreWrong, addedAt: disk.addedAt, streak }
}

export function mergeState(base: State, local: State, disk: State): State {
  return {
    progress: mergeRecords(base.progress, local.progress, disk.progress, mergeProgress),
    mistakes: mergeRecords(base.mistakes, local.mistakes, disk.mistakes, mergeMistake),
    quiz: mergeRecords(base.quiz, local.quiz, disk.quiz, mergeQuiz),
    ratings: mergeRecords(base.ratings ?? {}, local.ratings ?? {}, disk.ratings ?? {}, mergeRating),
    revisit: mergeRecords(base.revisit ?? {}, local.revisit ?? {}, disk.revisit ?? {}),
    mocks: mergeRecords(base.mocks ?? {}, local.mocks ?? {}, disk.mocks ?? {}, mergeJournal),
    weeks: mergeRecords(base.weeks ?? {}, local.weeks ?? {}, disk.weeks ?? {}, mergeJournal),
    examDate: local.examDate !== base.examDate ? local.examDate : disk.examDate,
    readingMode: local.readingMode !== base.readingMode ? local.readingMode : disk.readingMode,
    quizMode: local.quizMode !== base.quizMode ? local.quizMode : disk.quizMode
  }
}
