import type { Unit } from '../quiz-core'
import type { GradedResult } from '../quiz-session'

export const OPTION_LETTERS = 'ABCDE'

export function formatAnswer(unit: Unit): string {
  return unit.answer.map((index) => OPTION_LETTERS[index]).join('')
}

export function gradeVerdict(grade: GradedResult): string {
  if (grade.status === 'correct') return `正确，得 ${grade.score} 分`
  if (grade.status === 'partial') return `少选，得 ${grade.score} 分（满分 ${grade.full} 分）`
  return `错误，得 0 分（满分 ${grade.full} 分）`
}
