// 双模式自测共享的本轮作答与判分状态机（逐题闯关 / 整卷总览共用，每题每轮仅记一次，章节整轮仅存一次）
import { fullScore, scoreUnit, type Unit } from './quiz-core.ts'
import { mistakeKey } from './mistake-identity.ts'

export type QuizMode = 'chapter' | 'mistakes'
export type GradeStatus = 'correct' | 'partial' | 'wrong'

export interface GradedResult {
  score: number
  full: number
  status: GradeStatus
  removedFromMistakes: boolean
}

export interface MistakeEntry {
  chapter: string
  addedAt: string
  wrong: number
  streak: number
  lastMode?: QuizMode
}

export interface QuizScoreEntry {
  best: number
  bestTotal?: number
  total: number
  last: number
  at: string
}

export interface QuizPersistenceTarget {
  mistakes: Record<string, MistakeEntry>
  quiz: Record<string, QuizScoreEntry>
}

export interface QuizRoundState {
  units: Unit[]
  mode: QuizMode
  chapterId?: string
  picked: Record<string, number[]>
  graded: Record<string, GradedResult>
  recordedKeys: Set<string>
  roundSaved: boolean
  roundCompleted: boolean
  quizSaveCount: number
}

export function createQuizRound(
  units: Unit[],
  mode: QuizMode = 'chapter',
  chapterId?: string
): QuizRoundState {
  return {
    units: units.map((u) => ({ ...u })),
    mode,
    chapterId,
    picked: {},
    graded: {},
    recordedKeys: new Set<string>(),
    roundSaved: false,
    roundCompleted: false,
    quizSaveCount: 0
  }
}

/** 单选替换、多选/案例小题切换；已判分的题立即锁定不可改选 */
export function selectOptionInRound(round: QuizRoundState, unit: Unit, optIndex: number): boolean {
  if (round.graded[unit.key] || round.roundCompleted) return false
  const cur = round.picked[unit.key] ?? []
  if (unit.kind === 'single') {
    round.picked[unit.key] = [optIndex]
  } else {
    round.picked[unit.key] = cur.includes(optIndex)
      ? cur.filter((x) => x !== optIndex)
      : [...cur, optIndex].sort((a, b) => a - b)
  }
  return true
}

export function getRoundTotalScore(round: QuizRoundState): number {
  return round.units.reduce((sum, u) => sum + fullScore(u), 0)
}

export function getRoundEarnedScore(round: QuizRoundState): number {
  return round.units.reduce((sum, u) => {
    const g = round.graded[u.key]
    return sum + (g ? g.score : 0)
  }, 0)
}

function classifyGrade(score: number, full: number): GradeStatus {
  if (score === full) return 'correct'
  if (score > 0) return 'partial'
  return 'wrong'
}

function recordMistakeOnce(
  round: QuizRoundState,
  unit: Unit,
  isFull: boolean,
  store: QuizPersistenceTarget,
  dateStr: string
): boolean {
  if (round.recordedKeys.has(unit.key)) return false
  round.recordedKeys.add(unit.key)

  const key = mistakeKey(unit)
  const existing = store.mistakes[key]
  if (!isFull) {
    store.mistakes[key] = {
      chapter: unit.chapter,
      addedAt: existing?.addedAt ?? dateStr,
      wrong: (existing?.wrong ?? 0) + 1,
      streak: 0,
      lastMode: round.mode
    }
    return false
  }

  if (existing) {
    if (round.mode === 'mistakes' && existing.streak + 1 >= 2) {
      delete store.mistakes[key]
      return true
    }
    store.mistakes[key] = { ...existing, streak: existing.streak + 1, lastMode: round.mode }
  }
  return false
}

function maybeFinalizeRound(
  round: QuizRoundState,
  store: QuizPersistenceTarget,
  dateStr: string
) {
  const allGraded =
    round.units.length > 0 && round.units.every((u) => Boolean(round.graded[u.key]))
  if (!allGraded) return

  round.roundCompleted = true
  if (round.mode === 'chapter' && round.chapterId && !round.roundSaved) {
    const earned = getRoundEarnedScore(round)
    const total = getRoundTotalScore(round)
    const prev = store.quiz[round.chapterId]
    const prevTotal = prev?.bestTotal ?? prev?.total ?? 0
    const keepPreviousBest = prev && prev.best * total > earned * prevTotal
    store.quiz[round.chapterId] = {
      best: keepPreviousBest ? prev.best : earned,
      bestTotal: keepPreviousBest ? prevTotal : total,
      total,
      last: earned,
      at: dateStr
    }
    round.roundSaved = true
    round.quizSaveCount++
  }
}

function gradeUnansweredUnit(
  round: QuizRoundState,
  unit: Unit,
  store: QuizPersistenceTarget,
  dateStr: string
): GradedResult {
  const picked = round.picked[unit.key] ?? []
  const score = scoreUnit(unit, picked)
  const full = fullScore(unit)
  const removed = recordMistakeOnce(round, unit, score === full, store, dateStr)

  const result: GradedResult = {
    score,
    full,
    status: classifyGrade(score, full),
    removedFromMistakes: removed
  }
  round.graded[unit.key] = result
  return result
}

/** 逐题判分时，重复检查直接返回本轮已有结果。 */
export function gradeSingleUnit(
  round: QuizRoundState,
  unitKey: string,
  store: QuizPersistenceTarget,
  dateStr: string
): GradedResult | null {
  const unit = round.units.find((u) => u.key === unitKey)
  if (!unit) return null
  if (round.graded[unitKey]) return round.graded[unitKey]
  const result = gradeUnansweredUnit(round, unit, store, dateStr)
  maybeFinalizeRound(round, store, dateStr)
  return result
}

/**
 * 整卷提交（用于整卷总览「提交整卷」）。
 * 仅对本轮尚未判分的题执行判分（留空按 0 分计入错题），已判题保持原结果绝不重复写入。
 */
export function submitPaperRound(
  round: QuizRoundState,
  store: QuizPersistenceTarget,
  dateStr: string
): { newlyGradedCount: number; earned: number; total: number } {
  let newlyGradedCount = 0
  for (const unit of round.units) {
    if (round.graded[unit.key]) continue
    gradeUnansweredUnit(round, unit, store, dateStr)
    newlyGradedCount++
  }
  maybeFinalizeRound(round, store, dateStr)
  return {
    newlyGradedCount,
    earned: getRoundEarnedScore(round),
    total: getRoundTotalScore(round)
  }
}
