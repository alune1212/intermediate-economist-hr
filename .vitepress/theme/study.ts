// 首页工作台、课程目录与学习计划共用的纯状态计算函数
import {
  chapters,
  mergedRecommendedChapters,
  subjects,
  type Chapter
} from '../data/chapters.ts'
import { DEFAULT_EXAM_DATE, type Phase } from '../data/plan.ts'
import { REVIEW_DAYS, addDays, type ProgressRec } from './store.ts'

export interface DueReviewItem {
  key: string
  chapter: Chapter
  chapterId: string
  reviewIndex: number
  reviewDay: number
  dueDate: string
  overdueDays: number
  subjectShort: string
}

export type PhaseState = 'past' | 'current' | 'future'
export type PlanOverallState = 'pre-start' | 'in-progress' | 'ended'

/** 解析 YYYY-MM-DD 为本地零点时间戳 */
function parseLocalDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).getTime()
}

/** 计算两个 YYYY-MM-DD 本地自然日之间的天数差（a - b） */
export function diffCalendarDays(a: string, b: string): number {
  const ms = parseLocalDate(a) - parseLocalDate(b)
  return Math.round(ms / 86400000)
}

/** 计算距离目标考试日期的天数（最小为 0） */
export function calcDaysLeft(examDate: string | undefined, nowMs = Date.now()): number {
  const target = examDate || DEFAULT_EXAM_DATE
  const ms = new Date(`${target}T08:30:00+08:00`).getTime() - nowMs
  return Math.max(0, Math.ceil(ms / 86400000))
}

/**
 * 选择首页「下一站学习任务」章节：
 * 1. 按人力实务推荐章序（7-19, 1-6）与经济基础教材章序（1-37）交替合并；
 * 2. 先找首个状态为 learning 的章节；
 * 3. 若无 learning，再找首个状态为 todo 的章节；
 * 4. 若 56 章均已 done 或 solid，返回 null（由界面展示全通关态）。
 */
export function selectNextMissionChapter(
  getProgressFn: (id: string) => ProgressRec
): Chapter | null {
  const merged = mergedRecommendedChapters()
  const learning = merged.find((c) => getProgressFn(c.id).status === 'learning')
  if (learning) return learning
  const todo = merged.find((c) => getProgressFn(c.id).status === 'todo')
  if (todo) return todo
  return null
}

/**
 * 收集到期与逾期的未打卡节点及本次已打卡节点，按到期日从早到晚排序。
 */
export function collectDueReviews(
  nowDate: string,
  getProgressFn: (id: string) => ProgressRec,
  sessionReviewedKeys?: ReadonlySet<string>
): DueReviewItem[] {
  const out: DueReviewItem[] = []
  for (const c of chapters) {
    const rec = getProgressFn(c.id)
    if (!rec.firstDate) continue
    REVIEW_DAYS.forEach((d, idx) => {
      const key = `${c.id}::${idx}`
      if (rec.reviews[idx] && !sessionReviewedKeys?.has(key)) return
      const dueDate = addDays(rec.firstDate!, d)
      if (dueDate <= nowDate) {
        out.push({
          key,
          chapter: c,
          chapterId: c.id,
          reviewIndex: idx,
          reviewDay: d,
          dueDate,
          overdueDays: Math.max(0, diffCalendarDays(nowDate, dueDate)),
          subjectShort: subjects[c.subject].short
        })
      }
    })
  }
  return out.sort((a, b) => {
    const cmp = a.dueDate.localeCompare(b.dueDate)
    if (cmp !== 0) return cmp
    return a.key.localeCompare(b.key)
  })
}

/** 计算某个学习阶段相对于指定日期的状态与阶段内进度百分比 */
export function evaluatePhase(phase: Phase, nowDate: string): { state: PhaseState; pct: number } {
  if (!nowDate) return { state: 'future', pct: 0 }
  if (nowDate > phase.end) return { state: 'past', pct: 100 }
  if (nowDate >= phase.start) {
    const startMs = parseLocalDate(phase.start)
    const endMs = parseLocalDate(phase.end)
    const nowMs = parseLocalDate(nowDate)
    const span = Math.max(1, endMs - startMs)
    const pct = Math.min(100, Math.max(0, Math.round(((nowMs - startMs) / span) * 100)))
    return { state: 'current', pct }
  }
  return { state: 'future', pct: 0 }
}

/** 计算整个五阶段计划的宏观时间状态：计划尚未开始 / 进行中 / 已结束 */
export function evaluatePlanOverall(
  phaseList: Phase[],
  nowDate: string
): {
  status: PlanOverallState
  currentIndex: number
  firstStart: string
  lastEnd: string
} {
  const firstStart = phaseList[0]?.start ?? ''
  const lastEnd = phaseList[phaseList.length - 1]?.end ?? ''
  if (!nowDate || !phaseList.length) {
    return { status: 'pre-start', currentIndex: -1, firstStart, lastEnd }
  }
  if (nowDate < firstStart) {
    return { status: 'pre-start', currentIndex: -1, firstStart, lastEnd }
  }
  if (nowDate > lastEnd) {
    return { status: 'ended', currentIndex: -1, firstStart, lastEnd }
  }
  const idx = phaseList.findIndex((p) => nowDate >= p.start && nowDate <= p.end)
  return { status: 'in-progress', currentIndex: idx, firstStart, lastEnd }
}
