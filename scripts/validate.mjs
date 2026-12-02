// 内容校验：章节文件结构、自测题格式与题量、样板章双模式及依据门禁
// 用法：node scripts/validate.mjs [--only hr-03,econ-01] [--quiet]
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer } from 'vitepress'
import { chapters, chapterFile, subjects } from '../.vitepress/data/chapters.ts'
import { assertQuizFile, flatten } from '../.vitepress/theme/quiz-core.ts'
import { validateChapterMarkdown } from './validate-chapter.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const markdown = await createMarkdownRenderer(root, {}, '/')
markdown.core.ruler.disable('anchor', true)
const args = process.argv.slice(2)
const onlyArg = args.find((a) => a.startsWith('--only'))
const only = onlyArg ? (onlyArg.includes('=') ? onlyArg.split('=')[1] : args[args.indexOf(onlyArg) + 1]).split(',') : null
const quiet = args.includes('--quiet')

const MIN_CJK = { hr: 3000, econ: 2500 }
const MIN_Q = { hr: { single: 6, multi: 3, case: 1 }, econ: { single: 6, multi: 4, case: 0 } }

const errors = []
const warns = []
const stats = []

const cjkCount = (s) => (s.match(/[\u4e00-\u9fa5]/g) || []).length

function checkChapter(c) {
  const err = (m) => errors.push(`[${c.id}] ${m}`)
  const path = chapterFile(c)
  const file = join(root, path)
  if (!existsSync(file)) {
    err(`缺少章节文件 ${path}`)
    return { cjk: 0, isPilot: false }
  }
  const md = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const result = validateChapterMarkdown(markdown, md, c)
  for (const message of result.errors) err(message)
  for (const message of result.warnings) warns.push(`[${c.id}] ${message}`)
  const cjk = cjkCount(md.replace(/```[\s\S]*?```/g, ''))
  if (cjk < MIN_CJK[c.subject]) err(`正文汉字 ${cjk} 个，少于下限 ${MIN_CJK[c.subject]}`)
  return { cjk, isPilot: result.isPilot }
}

function checkUnitContent(unit, isPilot) {
  const err = (m) => errors.push(`[${unit.chapter}/${unit.key}] ${m}`)
  if (unit.stem.length < 8) err('题干过短')
  if (cjkCount(unit.explain) < 15) err('解析过短（至少 15 个汉字）')
  if (unit.options.some((o) => /^[A-E][.、．]/.test(o))) err('选项带了 A./B. 前缀（前端会自动加字母）')
  if (isPilot) {
    if (!unit.origin) err('样板章题目必须提供合法的 origin 来源类别')
    if (cjkCount(unit.basis ?? '') < 6) err('样板章题目必须提供至少 6 个汉字的 basis 法规/考纲依据')
  }
}

function checkQuiz(c, isPilot) {
  const err = (m) => errors.push(`[${c.id}/quiz] ${m}`)
  const file = join(root, 'data', 'quizzes', `${c.id}.json`)
  if (!existsSync(file)) return err(`缺少题目文件 data/quizzes/${c.id}.json`), 0
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
    assertQuizFile(data, c.id)
  } catch (e) {
    err(e instanceof SyntaxError ? `JSON 解析失败：${e.message}` : e.message)
    return 0
  }

  const count = { single: 0, multi: 0, case: 0 }
  for (const q of data.questions) {
    count[q.type]++
    if (q.type === 'case' && cjkCount(q.material) < 50) {
      errors.push(`[${c.id}/${q.id}] 案例材料过短（至少 50 个汉字）`)
    }
  }

  const units = flatten(data)
  let adaptedCount = 0
  for (const unit of units) {
    checkUnitContent(unit, isPilot)
    if (unit.origin === 'past-exam-adapted') adaptedCount++
  }

  const min = MIN_Q[c.subject]
  for (const k of Object.keys(min)) if (count[k] < min[k]) err(`${k} 题 ${count[k]} 道，少于下限 ${min[k]}`)
  if (isPilot && adaptedCount < 3) err(`样板章题库至少应包含 3 道经 2026 新规核验的历年真题考法（past-exam-adapted），实际 ${adaptedCount} 道`)
  return units.length
}

const targets = chapters.filter((c) => !only || only.includes(c.id))
if (only && targets.length !== only.length) errors.push(`--only 中有未知章节 id：${only.join(',')}`)
for (const c of targets) {
  const { cjk, isPilot } = checkChapter(c)
  const q = checkQuiz(c, isPilot)
  stats.push({ id: c.id, cjk: cjk ?? 0, q })
}
if (!only) {
  const validChapterFiles = new Set(chapters.map(chapterFile))
  for (const { dir } of Object.values(subjects)) {
    const directory = join(root, dir)
    if (!existsSync(directory)) continue
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/^ch\d.*\.md$/.test(entry.name)) continue
      const path = relative(root, join(entry.parentPath, entry.name))
      if (!validChapterFiles.has(path)) errors.push(`[chapter] 发现未在 chapters.ts 注册的多余章节文件：${path}`)
    }
  }

  const validQuizFiles = new Set(chapters.map((c) => `${c.id}.json`))
  for (const name of readdirSync(join(root, 'data', 'quizzes'))) {
    if (!name.endsWith('.json')) continue
    if (!validQuizFiles.has(name)) {
      errors.push(`[quiz] 发现未在 chapters.ts 注册的多余题库文件：data/quizzes/${name}`)
    }
  }
}

if (!quiet) {
  const tot = stats.reduce((a, s) => ({ cjk: a.cjk + s.cjk, q: a.q + s.q }), { cjk: 0, q: 0 })
  console.log(`已检查 ${stats.length} 章：正文汉字合计 ${tot.cjk}，题目（含案例小题）合计 ${tot.q}`)
}
for (const w of warns) console.warn('⚠ ' + w)
if (errors.length) {
  for (const e of errors) console.error('✘ ' + e)
  console.error(`\n校验失败：${errors.length} 个错误`)
  process.exit(1)
}
console.log('✔ 校验通过')
