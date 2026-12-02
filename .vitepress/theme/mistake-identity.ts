import type { Unit } from './quiz-core.ts'
import type { MistakeRec } from './study-state.ts'

/** 题号是跨版本标识，显示顺序由题库数组决定。 */
export function mistakeKey(unit: Pick<Unit, 'key'>): string {
  return `m2:${unit.key}`
}

// 核对 9a37cb4、3a4a987、418b349、4025db9 四版题库。0 表示旧题已被替换。
const shiftedMulti = { 8: 9, 9: 10, 10: 11, 11: 12 }
const previousNumbers: Record<string, Record<number, number>> = {
  'econ-02': { 3: 0, 4: 0, 5: 0, 6: 0, ...shiftedMulti, 11: 0 },
  'hr-01': { 6: 7, 7: 8, ...shiftedMulti },
  'econ-19': { 6: 7, 7: 8, 8: 9, 9: 11, 10: 12, 11: 13 },
  'econ-24': shiftedMulti,
  'econ-36': shiftedMulti,
  'hr-03': shiftedMulti,
  'hr-15': shiftedMulti,
  'hr-16': shiftedMulti,
  'hr-17': shiftedMulti
}

function legacyTarget(key: string, record: MistakeRec, exportedAt?: string): string {
  const match = /^((econ|hr)-(\d{2}))-(?:q(\d{2})|c01-([1-4]))$/.exec(key)
  if (!match || match[1] !== record.chapter) return key
  const [, chapter, subject, chapterNumber, question, caseItem] = match
  const number = Number(question)
  const pilot = chapter === 'econ-02' || chapter === 'hr-01'
  // 限于 v1 实际存在过的题号，避免未来新增的题目接管未知记录。
  if (+chapterNumber < 1 || +chapterNumber > (subject === 'hr' ? 19 : 37)) return key
  if (caseItem ? subject !== 'hr' : number < 1 || number > (pilot ? 12 : 13)) return key
  const previous = previousNumbers[chapter]?.[number]
  if (previous === undefined) return mistakeKey({ key })
  if (!previous) return key

  const changedAt = pilot ? '2026-11-30T02:14:00.000Z' : '2026-11-30T02:56:21.000Z'
  const earlyExport = exportedAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(exportedAt) &&
    Date.parse(exportedAt) < Date.parse(changedAt)
  // 当地日期跨时区；旧页面也能在改版后继续记录。重复作答可能混入新题的统计。
  const earlyFirstError = record.addedAt < '2026-11-29' && record.wrong === 1 && record.streak === 0
  if (!earlyExport && !earlyFirstError) return key
  return mistakeKey({ key: `${chapter}-q${String(previous).padStart(2, '0')}` })
}

export function migrateMistakes(records: Record<string, MistakeRec>, exportedAt?: string): Record<string, MistakeRec> {
  const migrated: Record<string, MistakeRec> = Object.create(null)
  for (const [key, record] of Object.entries(records)) {
    const target = legacyTarget(key, record, exportedAt)
    // 保留手工合并备份中的两条记录，避免重复累加或覆盖连对次数。
    const occupied = target !== key && (Object.hasOwn(records, target) || Object.hasOwn(migrated, target))
    migrated[occupied ? key : target] = record
  }
  return migrated
}
