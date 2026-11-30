// 自测题数据结构与加载（每章一个 JSON，按需懒加载）

export type QuestionOrigin = 'past-exam-adapted' | 'syllabus-original'

export const ORIGIN_LABEL: Record<QuestionOrigin, string> = {
  'past-exam-adapted': '历年真题考法·2026新规核验',
  'syllabus-original': '2026大纲原创'
}

export interface BaseQ {
  id: string
  stem: string
  options: string[]
  answer: number[] // 0 起始的选项下标
  explain: string
  point?: string
  origin?: QuestionOrigin
  basis?: string
}

export interface SingleQ extends BaseQ {
  type: 'single'
}
export interface MultiQ extends BaseQ {
  type: 'multi'
}
export interface CaseQ {
  id: string
  type: 'case'
  material: string
  point?: string
  origin?: QuestionOrigin
  basis?: string
  items: BaseQ[]
}

export type Question = SingleQ | MultiQ | CaseQ

export interface QuizFile {
  id: string
  questions: Question[]
}

/** 渲染与计分的最小单元：单选、多选，或案例题中的一小题 */
export interface Unit {
  key: string
  chapter: string
  kind: 'single' | 'multi' | 'case'
  stem: string
  options: string[]
  answer: number[]
  explain: string
  point?: string
  origin?: QuestionOrigin
  basis?: string
  material?: string
  caseId?: string
}

const loaders = import.meta.glob<QuizFile>('../../data/quizzes/*.json', { import: 'default' })

export const quizIds = Object.keys(loaders).map((k) => k.replace(/^.*\/(.+)\.json$/, '$1'))

export async function loadQuiz(id: string): Promise<QuizFile | null> {
  const key = Object.keys(loaders).find((k) => k.endsWith(`/${id}.json`))
  if (!key) return null
  return await loaders[key]()
}

export function flatten(file: QuizFile): Unit[] {
  const out: Unit[] = []
  for (const q of file.questions) {
    if (q.type === 'case') {
      for (const it of q.items) {
        out.push({
          key: it.id,
          chapter: file.id,
          kind: 'case',
          stem: it.stem,
          options: it.options,
          answer: it.answer,
          explain: it.explain,
          point: it.point ?? q.point,
          origin: it.origin ?? q.origin,
          basis: it.basis ?? q.basis,
          material: q.material,
          caseId: q.id
        })
      }
    } else {
      out.push({
        key: q.id,
        chapter: file.id,
        kind: q.type,
        stem: q.stem,
        options: q.options,
        answer: q.answer,
        explain: q.explain,
        point: q.point,
        origin: q.origin,
        basis: q.basis
      })
    }
  }
  return out
}

/** 满分：单选 1 分，多选与案例小题 2 分 */
export function fullScore(u: Unit): number {
  return u.kind === 'single' ? 1 : 2
}

/** 按考试规则计分：多选/案例错选不得分，少选每个正确选项得 0.5 分 */
export function scoreUnit(u: Unit, picked: number[]): number {
  if (!picked.length) return 0
  const ans = new Set(u.answer)
  if (picked.some((p) => !ans.has(p))) return 0
  if (u.kind === 'single') return 1
  if (picked.length === ans.size) return 2
  return 0.5 * picked.length
}
