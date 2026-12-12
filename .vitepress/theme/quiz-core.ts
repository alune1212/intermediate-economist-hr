// 自测题纯类型与考试计分核心（无 Vite 专属 API，供前端组件与 Node 回归测试共用）

export const ORIGIN_LABEL = {
  'past-exam-adapted': '历年真题考法（2026 新规核验）',
  'syllabus-original': '2026 大纲原创'
} as const

export type QuestionOrigin = keyof typeof ORIGIN_LABEL

interface ReviewGuide {
  section?: number // 讲义中主考点所在的节号，从 1 开始
  reference?: number // 对应《易混对比表》的表号
  referenceRow?: number // 表内正文行号，从 1 开始。跨行比较时省略
  shortWhy?: string
  revision?: number // 缺省为初版，选项改写时递增
}

export interface BaseQ extends ReviewGuide {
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
export interface Unit extends ReviewGuide {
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

const OPTION_RULES = {
  single: { options: 4, minAnswers: 1, maxAnswers: 1 },
  multi: { options: 5, minAnswers: 2, maxAnswers: 4 },
  case: { options: 4, minAnswers: 1, maxAnswers: 4 }
} satisfies Record<Unit['kind'], { options: number; minAnswers: number; maxAnswers: number }>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireQuizField(condition: boolean, path: string, message: string): asserts condition {
  if (!condition) throw new TypeError(`${path} ${message}`)
}

function checkQuestionFields(
  value: unknown, path: string, parentId: string, seenIds: Set<string>
): asserts value is Record<string, unknown> & { id: string } {
  requireQuizField(isRecord(value), path, '应为对象')
  const { id, origin } = value
  requireQuizField(typeof id === 'string' && id.startsWith(`${parentId}-`), `${path}.id`, `应以 ${parentId}- 开头`)
  requireQuizField(!seenIds.has(id), `${path}.id`, '题目 id 重复')
  seenIds.add(id)
  for (const field of ['point', 'basis']) {
    requireQuizField(value[field] === undefined || typeof value[field] === 'string', `${path}.${field}`, '应为字符串')
  }
  requireQuizField(
    origin === undefined || (typeof origin === 'string' && Object.hasOwn(ORIGIN_LABEL, origin)),
    `${path}.origin`,
    `应为 ${Object.keys(ORIGIN_LABEL).join(' 或 ')}`
  )
}

function checkAnswerable(value: Record<string, unknown>, path: string, kind: Unit['kind']) {
  const rule = OPTION_RULES[kind]
  requireQuizField(typeof value.stem === 'string', `${path}.stem`, '应为字符串')
  requireQuizField(typeof value.explain === 'string', `${path}.explain`, '应为字符串')
  for (const field of ['section', 'reference', 'referenceRow', 'revision']) {
    const number = value[field]
    requireQuizField(
      number === undefined || (typeof number === 'number' && Number.isSafeInteger(number) && number > 0),
      `${path}.${field}`,
      '应为从 1 开始的正整数'
    )
  }
  requireQuizField(
    value.referenceRow === undefined || value.reference !== undefined,
    `${path}.referenceRow`,
    '指定正文行号时必须同时提供表号 reference'
  )
  requireQuizField(
    value.shortWhy === undefined || (typeof value.shortWhy === 'string' && value.shortWhy.trim().length > 0),
    `${path}.shortWhy`,
    '应为非空字符串'
  )
  const { options, answer } = value
  requireQuizField(
    Array.isArray(options) && options.length === rule.options && options.every((option) => typeof option === 'string' && option.length > 0),
    `${path}.options`,
    `应为 ${rule.options} 个非空字符串`
  )
  requireQuizField(
    Array.isArray(answer) && answer.length >= rule.minAnswers && answer.length <= rule.maxAnswers,
    `${path}.answer`,
    `答案个数应在 ${rule.minAnswers}–${rule.maxAnswers} 之间`
  )
  requireQuizField(new Set(answer).size === answer.length, `${path}.answer`, '答案有重复下标')
  requireQuizField(
    answer.every((index) => Number.isInteger(index) && index >= 0 && index < options.length),
    `${path}.answer`,
    '答案下标越界或不是整数'
  )
}

/** 验证题库结构与答题格式，保留案例元数据的继承，由内容校验单独检查编写要求。 */
export function assertQuizFile(value: unknown, expectedId: string): asserts value is QuizFile {
  requireQuizField(isRecord(value), '题库', '应为对象')
  requireQuizField(value.id === expectedId, '题库 id', `应为 ${expectedId}`)
  requireQuizField(Array.isArray(value.questions), '题库 questions', '应为数组')
  const seenIds = new Set<string>()
  for (const [index, q] of value.questions.entries()) {
    const path = `questions[${index}]`
    checkQuestionFields(q, path, expectedId, seenIds)
    if (q.type === 'case') {
      requireQuizField(typeof q.material === 'string', `${path}.material`, '应为字符串')
      requireQuizField(
        Array.isArray(q.items) && q.items.length >= 2 && q.items.length <= 5,
        `${path}.items`,
        '案例小题应为 2–5 道'
      )
      for (const [itemIndex, item] of q.items.entries()) {
        const itemPath = `${path}.items[${itemIndex}]`
        checkQuestionFields(item, itemPath, q.id, seenIds)
        checkAnswerable(item, itemPath, 'case')
      }
    } else {
      requireQuizField(q.type === 'single' || q.type === 'multi', `${path}.type`, '未知题型')
      checkAnswerable(q, path, q.type)
    }
  }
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
          section: it.section,
          reference: it.reference,
          referenceRow: it.referenceRow,
          shortWhy: it.shortWhy,
          revision: it.revision,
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
        section: q.section,
        reference: q.reference,
        referenceRow: q.referenceRow,
        shortWhy: q.shortWhy,
        revision: q.revision,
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

export const PARTIAL_OPTION_SCORE = 0.5

/** 按考试规则计分：多选/案例错选不得分，少选每个正确选项得 0.5 分 */
export function scoreUnit(u: Unit, picked: number[]): number {
  if (!picked.length) return 0
  const ans = new Set(u.answer)
  if (picked.some((p) => !ans.has(p))) return 0
  if (u.kind === 'single' || picked.length === ans.size) return fullScore(u)
  return PARTIAL_OPTION_SCORE * picked.length
}
