// 先校验完整备份，再把当前标签页实际改动的记录合并到最新存档。
import { migrateMistakes } from './mistake-identity.ts'
import type { State, ProgressRec, QuizRec, MistakeRec } from './store.ts'

export const APP_ID = 'intermediate-economist-hr'

export function emptyState(): State {
  return { progress: {}, mistakes: {}, quiz: {}, readingMode: 'guided', quizMode: 'instant' }
}

function invalid(): never {
  throw new Error('学习备份格式无效或版本不受支持')
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const stamp = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value
}

function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function records<T>(value: unknown, read: (item: Record<string, unknown>) => T): Record<string, T> {
  if (value === undefined) return {}
  return Object.fromEntries(Object.entries(object(value)).map(([id, item]) => {
    if (!id || id in Object.prototype) invalid()
    return [id, read(object(item))]
  }))
}

function progress(item: Record<string, unknown>): ProgressRec {
  const { status, firstDate, reviews } = item
  if (status !== 'todo' && status !== 'learning' && status !== 'done' && status !== 'solid') invalid()
  if (firstDate !== undefined && !validDate(firstDate)) invalid()
  if (reviews !== undefined && (!Array.isArray(reviews) || reviews.length > 3 || !reviews.every(v => typeof v === 'boolean'))) invalid()
  return { status, reviews: [0, 1, 2].map(i => reviews?.[i] ?? false), ...(firstDate && { firstDate }) }
}

function mistake(item: Record<string, unknown>): MistakeRec {
  const { chapter, addedAt, wrong, streak, lastMode } = item
  if (typeof chapter !== 'string' || !chapter || !validDate(addedAt) ||
    !number(wrong) || !Number.isInteger(wrong) || !number(streak) || !Number.isInteger(streak)) invalid()
  if (lastMode !== undefined && lastMode !== 'chapter' && lastMode !== 'mistakes') invalid()
  return { chapter, addedAt, wrong, streak, ...(lastMode && { lastMode }) }
}

function quiz(item: Record<string, unknown>): QuizRec {
  const { best, bestTotal, total, last, at } = item
  if (!number(total) || !total || !number(last) || last > total || !number(best) || !validDate(at)) invalid()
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
    const fields = ['progress', 'mistakes', 'quiz', 'examDate', 'readingMode', 'quizMode', 'generation', 'clearLegacy']
    if (!Object.keys(value).every(key => fields.includes(key))) invalid()
    return
  }
  // 兼容仅含有效章节进度的旧格式，空对象不能用来清空学习记录。
  if (Object.keys(value).length !== 1 || !Object.hasOwn(value, 'progress')) invalid()
  const ids = Object.keys(object(value.progress))
  if (!ids.length || !ids.every(id => /^(?:hr-(?:0[1-9]|1[0-9])|econ-(?:0[1-9]|[12][0-9]|3[0-7]))$/.test(id))) invalid()
}

export function decodeState(raw: string, importing = false): { data: State; generation: string; clearLegacy: boolean } {
  const value = object(JSON.parse(raw))
  if (importing) validateBackup(value)
  if (value.generation !== undefined && typeof value.generation !== 'string') invalid()
  const { examDate, readingMode, quizMode } = value
  if (examDate !== undefined && !validDate(examDate)) invalid()
  if (readingMode !== undefined && readingMode !== 'guided' && readingMode !== 'review') invalid()
  if (quizMode !== undefined && quizMode !== 'instant' && quizMode !== 'exam') invalid()
  return {
    data: {
      progress: records(value.progress, progress),
      mistakes: migrateMistakes(records(value.mistakes, mistake), typeof value.exportedAt === 'string' ? value.exportedAt : undefined),
      quiz: records(value.quiz, quiz),
      examDate,
      readingMode: readingMode ?? 'guided',
      quizMode: quizMode ?? 'instant'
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
  resolve: Conflict<T>): Record<string, T> {
  const result = { ...disk }
  for (const id of new Set([...Object.keys(base), ...Object.keys(local)])) {
    if (same(base[id], local[id])) continue
    const value = same(base[id], disk[id]) ? local[id] : resolve(base[id], local[id], disk[id])
    if (value === undefined) delete result[id]
    else result[id] = value
  }
  return result
}

const mergeProgress: Conflict<ProgressRec> = (base, local, disk) => {
  if (!local || !disk) return local
  return {
    status: local.status !== (base?.status ?? 'todo') ? local.status : disk.status,
    reviews: local.reviews.map((yes, i) => yes !== (base?.reviews[i] ?? false) ? yes : disk.reviews[i]),
    firstDate: disk.firstDate ?? local.firstDate
  }
}

const mergeQuiz: Conflict<QuizRec> = (_, local, disk) => {
  if (!local || !disk || disk.best * (local.bestTotal ?? local.total) <= local.best * (disk.bestTotal ?? disk.total)) return local
  return { ...local, best: disk.best, bestTotal: disk.bestTotal ?? disk.total }
}

const mergeMistake: Conflict<MistakeRec> = (base, local, disk) => {
  if (!local) {
    // 本页按旧的连对次数移出题目，但另一页已答错；本次满分只能重新累计一次。
    if (base && disk && disk.wrong > base.wrong && disk.streak === 0) return { ...disk, streak: 1, lastMode: 'mistakes' }
    return undefined
  }
  const moreWrong = local.wrong - (base?.wrong ?? 0)
  if (!disk) return moreWrong > 0 ? { ...local, wrong: moreWrong } : undefined
  const streak = moreWrong > 0 ? local.streak : disk.streak + local.streak - (base?.streak ?? 0)
  if (local.lastMode === 'mistakes' && streak >= 2) return undefined
  return { ...local, wrong: disk.wrong + moreWrong, addedAt: disk.addedAt, streak }
}

export function mergeState(base: State, local: State, disk: State): State {
  return {
    progress: mergeRecords(base.progress, local.progress, disk.progress, mergeProgress),
    mistakes: mergeRecords(base.mistakes, local.mistakes, disk.mistakes, mergeMistake),
    quiz: mergeRecords(base.quiz, local.quiz, disk.quiz, mergeQuiz),
    examDate: local.examDate !== base.examDate ? local.examDate : disk.examDate,
    readingMode: local.readingMode !== base.readingMode ? local.readingMode : disk.readingMode,
    quizMode: local.quizMode !== base.quizMode ? local.quizMode : disk.quizMode
  }
}
