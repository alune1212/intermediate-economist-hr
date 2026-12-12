import { REVIEW_DAYS } from '../data/plan.ts'

export const STATUS_LABEL = {
  todo: '未开始',
  learning: '学习中',
  done: '一轮完成',
  solid: '已巩固'
} as const

export type Status = keyof typeof STATUS_LABEL
export const STATUSES = Object.keys(STATUS_LABEL) as readonly Status[]

export function isCompleted(status: Status): boolean {
  return status === 'done' || status === 'solid'
}

export const READING_MODES = ['guided', 'review'] as const
export const QUIZ_DISPLAY_MODES = ['instant', 'exam'] as const
export const QUIZ_ROUND_MODES = ['chapter', 'mistakes'] as const
export type ReadingMode = typeof READING_MODES[number]
export type QuizDisplayMode = typeof QUIZ_DISPLAY_MODES[number]
export type QuizRoundMode = typeof QUIZ_ROUND_MODES[number]
export const DEFAULT_STATUS = 'todo'
export const DEFAULT_READING_MODE = READING_MODES[0]
export const DEFAULT_QUIZ_DISPLAY_MODE = QUIZ_DISPLAY_MODES[0]
export const DEFAULT_QUIZ_ROUND_MODE = QUIZ_ROUND_MODES[0]

export const EVIDENCE_KEYS = ['open', 'variant', 'transfer', 'recall'] as const
export const EVIDENCE_RESULTS = ['correct', 'wrong', 'recalled', 'unsure'] as const
export const CARD_LEVELS = ['known', 'unsure', 'again'] as const
export type EvidenceKey = typeof EVIDENCE_KEYS[number]

export interface EvidenceRec {
  at: string
  result: typeof EVIDENCE_RESULTS[number]
  firstCorrect?: boolean // 重答更新最近结果，保留独立首答的对错
  firstAt?: string
}

export interface CardRating {
  at: string
  level: typeof CARD_LEVELS[number]
}

export interface ProgressRec {
  status: Status
  firstDate?: string // 首次开始学习的日期 YYYY-MM-DD
  reviews: readonly boolean[] // 与 REVIEW_DAYS 对应
  bookmark?: { section: number; at: number }
  studied?: readonly number[] // 已确认学过的节号，从 1 开始
  evidence?: Record<string, EvidenceRec>
}

export interface MistakeRec {
  chapter: string
  addedAt: string
  wrong: number
  streak: number // 自测与重做共享连续满分次数
  lastMode?: QuizRoundMode
  reason?: string
}

export interface QuizRec {
  best: number
  bestTotal?: number
  total: number
  last: number
  at: string
}

export interface MockRecord {
  date: string
  subject: 'econ' | 'hr'
  title: string
  single: number
  multi: number
  cases: number
  minutes: number
  notes: string
}

export interface WeeklyRecord {
  week: string
  hours: number
  summary: string
  difficulty: string
  next: string
}

export interface State {
  progress: Record<string, ProgressRec>
  mistakes: Record<string, MistakeRec>
  quiz: Record<string, QuizRec>
  ratings?: Record<string, CardRating>
  revisit?: Record<string, string> // 章号:节号 → 下次练习的本地日期
  mocks?: Record<string, MockRecord>
  weeks?: Record<string, WeeklyRecord>
  examDate?: string
  readingMode: ReadingMode
  quizMode: QuizDisplayMode
}

export function reviewFlags(saved: readonly boolean[] = []): boolean[] {
  return REVIEW_DAYS.map((_, index) => saved[index] ?? false)
}

export function emptyProgress(): ProgressRec {
  return { status: DEFAULT_STATUS, reviews: reviewFlags() }
}

export function emptyState(): State {
  return {
    progress: {}, mistakes: {}, quiz: {}, ratings: {}, revisit: {}, mocks: {}, weeks: {},
    readingMode: DEFAULT_READING_MODE, quizMode: DEFAULT_QUIZ_DISPLAY_MODE
  }
}

export function bestScoreTotal(quiz: QuizRec): number {
  return quiz.bestTotal ?? quiz.total
}

export function keepBestQuizScore(current: QuizRec, previous?: QuizRec): QuizRec {
  if (!previous) return current
  const previousTotal = bestScoreTotal(previous)
  if (previous.best * bestScoreTotal(current) <= current.best * previousTotal) return current
  return { ...current, best: previous.best, bestTotal: previousTotal }
}

export function shouldRemoveMistake(mode: QuizRoundMode | undefined, streak: number): boolean {
  return mode === 'mistakes' && streak >= 2
}
