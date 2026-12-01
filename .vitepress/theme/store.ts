// 浏览器本地存储的学习状态（进度、复习打卡、错题、自测成绩、考试日期、阅读与做题模式）
import { effectScope, reactive, ref, watch } from 'vue'

export type Status = 'todo' | 'learning' | 'done' | 'solid'
export type ReadingMode = 'guided' | 'review'
export type QuizMode = 'instant' | 'exam'

export const STATUS_LABEL: Record<Status, string> = {
  todo: '未开始',
  learning: '学习中',
  done: '一轮完成',
  solid: '已巩固'
}

export const REVIEW_DAYS = [2, 7, 21]

export interface ProgressRec {
  status: Status
  firstDate?: string // 首次开始学习的日期 YYYY-MM-DD
  reviews: boolean[] // 与 REVIEW_DAYS 对应
}

export interface MistakeRec {
  chapter: string
  addedAt: string
  wrong: number
  streak: number // 在错题本中连续做对次数，≥2 自动移出
}

export interface QuizRec {
  best: number
  total: number
  last: number
  at: string
}

interface State {
  progress: Record<string, ProgressRec>
  mistakes: Record<string, MistakeRec>
  quiz: Record<string, QuizRec>
  examDate?: string
  readingMode: ReadingMode
  quizMode: QuizMode
}

const KEY = 'ehr:v1'

export const state = reactive<State>({
  progress: {},
  mistakes: {},
  quiz: {},
  readingMode: 'guided',
  quizMode: 'instant'
})

/** 每次整份状态被加载、导入、重置或跨标签页同步时递增，供视图重建会话快照 */
export const stateVersion = ref(0)

let loaded = false

export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00')
  d.setDate(d.getDate() + n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function normalizeProgressMap(raw: unknown): Record<string, ProgressRec> {
  if (!isPlainRecord(raw)) return {}
  const out: Record<string, ProgressRec> = {}
  for (const [id, item] of Object.entries(raw)) {
    if (!isPlainRecord(item)) continue
    const st = item.status
    const status: Status =
      st === 'learning' || st === 'done' || st === 'solid' || st === 'todo' ? st : 'todo'
    const revArr = Array.isArray(item.reviews) ? item.reviews : []
    const reviews = REVIEW_DAYS.map((_, idx) => Boolean(revArr[idx]))
    const rec: ProgressRec = { status, reviews }
    if (typeof item.firstDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.firstDate)) {
      rec.firstDate = item.firstDate
    }
    out[id] = rec
  }
  return out
}

function apply(raw: string | null) {
  let data: Partial<State> = {}
  try {
    const parsed = raw ? JSON.parse(raw) : {}
    data = isPlainRecord(parsed) ? (parsed as Partial<State>) : {}
  } catch {
    data = {}
  }
  state.progress = normalizeProgressMap(data.progress)
  state.mistakes = isPlainRecord(data.mistakes) ? (data.mistakes as Record<string, MistakeRec>) : {}
  state.quiz = isPlainRecord(data.quiz) ? (data.quiz as Record<string, QuizRec>) : {}
  state.examDate = typeof data.examDate === 'string' ? data.examDate : undefined
  state.readingMode = data.readingMode === 'review' ? 'review' : 'guided'
  state.quizMode = data.quizMode === 'exam' ? 'exam' : 'instant'
  stateVersion.value++
}

/** 只在客户端 onMounted 中调用 */
export function loadState() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  apply(localStorage.getItem(KEY))
  // 首次读取可能来自章节组件，持久化监听需要在站内换页后继续运行。
  effectScope(true).run(() => {
    watch(state, () => localStorage.setItem(KEY, JSON.stringify(state)), { deep: true })
  })
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) apply(e.newValue)
  })
}

export function getProgress(id: string): ProgressRec {
  return state.progress[id] ?? { status: 'todo', reviews: [false, false, false] }
}

export function setStatus(id: string, status: Status) {
  const rec = { ...getProgress(id), status }
  if (status !== 'todo' && !rec.firstDate) rec.firstDate = today()
  state.progress[id] = rec
}

export function toggleReview(id: string, i: number) {
  const rec = getProgress(id)
  const reviews = [...rec.reviews]
  reviews[i] = !reviews[i]
  state.progress[id] = { ...rec, reviews, firstDate: rec.firstDate ?? today() }
}

export function setReadingMode(mode: ReadingMode) {
  state.readingMode = mode
}

export function setQuizMode(mode: QuizMode) {
  state.quizMode = mode
}

export function exportState(): string {
  return JSON.stringify({ app: 'intermediate-economist-hr', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2)
}

export function importState(text: string) {
  const data = JSON.parse(text)
  if (!isPlainRecord(data)) throw new Error('文件格式不正确')
  apply(JSON.stringify(data))
}

export function resetState() {
  apply('{}')
}
