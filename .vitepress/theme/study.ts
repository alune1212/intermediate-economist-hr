// 首页工作台、课程目录与学习计划共用的纯状态计算函数
import {
  chapters,
  mergedRecommendedChapters,
  subjects,
  type Chapter
} from '../data/chapters.ts'
import { DEFAULT_EXAM_DATE, REVIEW_DAYS, type Phase } from '../data/plan.ts'
import { addDays, diffCalendarDays, today } from './calendar.ts'
import type { ProgressRec } from './study-state.ts'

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

/** 按本地自然日计算，考试当天及以后均显示 0 天。 */
export function calcDaysLeft(examDate: string | undefined, nowMs = Date.now()): number {
  return Math.max(0, diffCalendarDays(examDate || DEFAULT_EXAM_DATE, today(new Date(nowMs))))
}

/**
 * 选择首页「下一站学习任务」章节：
 * 1. 按人力实务推荐章序（7-19, 1-6）与经济基础教材章序（1-37）交替合并；
 * 2. 在学习中的章节里优先取最近一次明确保存的有效书签，同时间或无书签时按原顺序；
 * 3. 若无 learning，再找首个状态为 todo 的章节；
 * 4. 若 56 章均已 done 或 solid，返回 null（由界面展示全通关态）。
 */
export function selectNextMissionChapter(
  getProgressFn: (id: string) => ProgressRec,
  merged: readonly Chapter[] = mergedRecommendedChapters()
): Chapter | null {
  const learning = merged
    .filter((c) => getProgressFn(c.id).status === 'learning')
    .sort((a, b) => (validBookmark(b, getProgressFn(b.id))?.at ?? 0) -
      (validBookmark(a, getProgressFn(a.id))?.at ?? 0))[0]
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
    const { firstDate, reviews } = rec
    if (!firstDate) continue
    REVIEW_DAYS.forEach((d, idx) => {
      const key = `${c.id}::${idx}`
      if (reviews[idx] && !sessionReviewedKeys?.has(key)) return
      const dueDate = addDays(firstDate, d)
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
    const span = Math.max(1, diffCalendarDays(phase.end, phase.start))
    const elapsed = diffCalendarDays(nowDate, phase.start)
    const pct = Math.min(100, Math.max(0, Math.round((elapsed / span) * 100)))
    return { state: 'current', pct }
  }
  return { state: 'future', pct: 0 }
}

/** 计算整个五阶段计划的宏观时间状态：计划尚未开始 / 进行中 / 已结束 */
export function evaluatePlanOverall(
  phaseList: readonly Phase[],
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

export function validBookmark(chapter: Chapter, rec: ProgressRec) {
  const mark = rec.bookmark
  return mark && chapter.sections[mark.section - 1] ? mark : undefined
}

export function nextReviewDate(rec: ProgressRec): string | undefined {
  const day = REVIEW_DAYS.find((_, i) => !rec.reviews[i])
  return rec.firstDate && day ? addDays(rec.firstDate, day) : undefined
}

// 旧备份无节记录时仍可按章复习。有逐节记录时，只取明确学过的节。
export function reviewSection(chapter: Chapter, rec: ProgressRec, entry: number, index = 0) {
  const studied = rec.studied?.filter(n => chapter.sections[n - 1]) ?? []
  if (!studied.length) return entry
  const last = validBookmark(chapter, rec)?.section
  const recent = last && studied.includes(last) ? last : studied[0]
  // 先回忆上次读的节，后两次优先换题和迁移。未读过入口节时按已学范围轮换。
  if (!index) return recent
  if (studied.includes(entry)) return entry
  return studied[(studied.indexOf(recent) + index) % studied.length]
}

export function sectionRevisits(revisit: Readonly<Record<string, string>> = {}) {
  return Object.entries(revisit).flatMap(([key, date]) => {
    const [id, number] = key.split(':')
    const chapter = chapters.find(c => c.id === id)
    const section = Number(number)
    if (!chapter?.sections[section - 1]) return []
    return [{ key, date, chapter, section }]
  }).sort((a, b) => a.date.localeCompare(b.date))
}
