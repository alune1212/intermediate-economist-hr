const DAY_MS = 86_400_000

function formatDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function today(date = new Date()): string {
  return formatDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

// ISO 自然日按 UTC 解析，增减日期不受本地夏令时影响。
export function addDays(date: string, days: number): string {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + days)
  return formatDate(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate())
}

export function diffCalendarDays(a: string, b: string): number {
  return (Date.parse(a) - Date.parse(b)) / DAY_MS
}
