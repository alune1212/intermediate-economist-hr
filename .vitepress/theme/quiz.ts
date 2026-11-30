// 自测题数据结构与加载（每章一个 JSON，按需懒加载）
export {
  flatten,
  fullScore,
  ORIGIN_LABEL,
  scoreUnit,
  type BaseQ,
  type SingleQ,
  type MultiQ,
  type CaseQ,
  type Question,
  type QuestionOrigin,
  type QuizFile,
  type Unit
} from './quiz-core'
import type { QuizFile } from './quiz-core'

const loaders = import.meta.glob<QuizFile>('../../data/quizzes/*.json', { import: 'default' })

export const quizIds = Object.keys(loaders).map((k) => k.replace(/^.*\/(.+)\.json$/, '$1'))

export async function loadQuiz(id: string): Promise<QuizFile | null> {
  const key = Object.keys(loaders).find((k) => k.endsWith(`/${id}.json`))
  if (!key) return null
  return await loaders[key]()
}
