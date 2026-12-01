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

const urls = import.meta.glob<string>('../../data/quizzes/*.json', {
  query: '?url',
  import: 'default',
  eager: true
})

export const quizIds = Object.keys(urls).map((key) => key.replace(/^.*\/(.+)\.json$/, '$1'))

export async function loadQuiz(id: string, cache: RequestCache = 'default', signal?: AbortSignal): Promise<QuizFile | null> {
  const url = urls[`../../data/quizzes/${id}.json`]
  if (!url) return null
  // 用 Fetch 读取数据，使浏览器无需刷新页面即可重试失败的请求。
  const response = await fetch(url, { cache, signal })
  if (!response.ok) throw new Error(`题库加载失败（${response.status}）`)
  return await response.json()
}
