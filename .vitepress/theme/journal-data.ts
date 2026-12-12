import { addDays, isCalendarDate } from './calendar.ts'
import type { MockRecord, WeeklyRecord } from './study-state.ts'

// 各题型满分与考试指南第二节保持一致。
export const mockLimits = {
  econ: { single: 70, multi: 70, cases: 0 },
  hr: { single: 60, multi: 40, cases: 40 }
} as const

export function mondayOf(date: string): string {
  return addDays(date, -((new Date(date).getUTCDay() + 6) % 7))
}

function hasFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key))
}

function validText(value: unknown, max = 1000): value is string {
  return typeof value === 'string' && value.length <= max
}

function validScore(value: unknown, max: number, step: number): boolean {
  return typeof value === 'number' && value >= 0 && value <= max && value % step === 0
}

export function isValidMock(id: string, entry: unknown): entry is MockRecord {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || id in Object.prototype || id === 'prototype') return false
  if (!hasFields(entry, ['date', 'subject', 'title', 'single', 'multi', 'cases', 'minutes', 'notes'])) return false
  if (entry.subject !== 'hr' && entry.subject !== 'econ') return false
  const limits = mockLimits[entry.subject]
  return isCalendarDate(entry.date) && validText(entry.title, 80) && !!entry.title.trim()
    && validScore(entry.single, limits.single, 1)
    && validScore(entry.multi, limits.multi, 0.5)
    && validScore(entry.cases, limits.cases, 0.5)
    && typeof entry.minutes === 'number' && Number.isInteger(entry.minutes)
    && entry.minutes > 0 && entry.minutes <= 1440 && validText(entry.notes)
}

export function isValidWeek(id: string, entry: unknown): entry is WeeklyRecord {
  if (!hasFields(entry, ['week', 'hours', 'summary', 'difficulty', 'next'])) return false
  return isCalendarDate(id) && id === entry.week && mondayOf(id) === id && isCalendarDate(addDays(id, 6))
    && typeof entry.hours === 'number' && entry.hours >= 0 && entry.hours <= 168
    && validText(entry.summary) && validText(entry.difficulty) && validText(entry.next)
    && !!(entry.hours || entry.summary.trim() || entry.difficulty.trim() || entry.next.trim())
}
