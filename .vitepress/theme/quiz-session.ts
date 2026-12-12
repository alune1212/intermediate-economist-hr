// 双模式自测共享的本轮作答与判分状态机（逐题闯关 / 整卷总览共用，每题每轮仅记一次，章节整轮仅存一次）
import { fullScore, scoreUnit, type Unit } from './quiz-core.ts'
import { mistakeKey } from './mistake-identity.ts'
import { DEFAULT_QUIZ_ROUND_MODE, keepBestQuizScore, shouldRemoveMistake, type QuizRoundMode, type State } from './study-state.ts'

export type GradeStatus = 'correct' | 'partial' | 'wrong'

export interface GradedResult {
  score: number
  full: number
  status: GradeStatus
  removedFromMistakes: boolean
}

type QuizPersistenceTarget = Pick<State, 'mistakes' | 'quiz'>

export interface QuizRoundState {
  units: Unit[]
  mode: QuizRoundMode
  chapterId?: string
  picked: Record<string, number[]>
  graded: Record<string, GradedResult>
  roundCompleted: boolean
}

export function createQuizRound(
  units: Unit[],
  mode: QuizRoundMode = DEFAULT_QUIZ_ROUND_MODE,
  chapterId?: string
): QuizRoundState {
  return {
    units: units.map((u) => ({ ...u })),
    mode,
    chapterId,
    picked: {},
    graded: {},
    roundCompleted: false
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

function recordMistake(
  round: QuizRoundState,
  unit: Unit,
  isFull: boolean,
  store: QuizPersistenceTarget,
  dateStr: string
): boolean {
  const key = mistakeKey(unit)
  const existing = store.mistakes[key]
  if (!isFull) {
    store.mistakes[key] = {
      chapter: unit.chapter,
      addedAt: existing?.addedAt ?? dateStr,
      wrong: (existing?.wrong ?? 0) + 1,
      streak: 0,
      ...(existing?.reason && { reason: existing.reason }),
      lastMode: round.mode
    }
    return false
  }

  if (existing) {
    const streak = existing.streak + 1
    if (shouldRemoveMistake(round.mode, streak)) {
      delete store.mistakes[key]
      return true
    }
    store.mistakes[key] = { ...existing, streak, lastMode: round.mode }
  }
  return false
}

function maybeFinalizeRound(
  round: QuizRoundState,
  store: QuizPersistenceTarget,
  dateStr: string
) {
  if (round.roundCompleted || !round.units.length || !round.units.every((u) => round.graded[u.key])) return

  if (round.mode === 'chapter' && round.chapterId) {
    const earned = getRoundEarnedScore(round)
    const total = getRoundTotalScore(round)
    store.quiz[round.chapterId] = keepBestQuizScore({
      best: earned,
      bestTotal: total,
      total,
      last: earned,
      at: dateStr
    }, store.quiz[round.chapterId])
  }
  round.roundCompleted = true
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
  const removed = recordMistake(round, unit, score === full, store, dateStr)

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
