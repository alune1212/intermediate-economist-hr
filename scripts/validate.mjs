// 内容校验：章节文件结构、自测题格式与题量、样板章双模式及依据门禁
// 用法：node scripts/validate.mjs [--only hr-03,econ-01] [--quiet]
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer } from 'vitepress'
import { chapters, chapterFile } from '../.vitepress/data/chapters.ts'
import { assertQuizFile, flatten } from '../.vitepress/theme/quiz-core.ts'
import { checkQuickChecks } from './validate-quick-checks.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const markdown = await createMarkdownRenderer(root, {}, '/')
markdown.core.ruler.disable('anchor', true)
const args = process.argv.slice(2)
const onlyArg = args.find((a) => a.startsWith('--only'))
const only = onlyArg ? (onlyArg.includes('=') ? onlyArg.split('=')[1] : args[args.indexOf(onlyArg) + 1]).split(',') : null
const quiet = args.includes('--quiet')

const H2_BOOK = ['本章导读', '核心脉络', '正文精讲', '2026 新增/修改', '易混对比', '速记卡', '自测题']
const MIN_CJK = { hr: 3000, econ: 2500 }
const MIN_Q = { hr: { single: 6, multi: 3, case: 1 }, econ: { single: 6, multi: 4, case: 0 } }
const ALLOWED_TAGS = 'ChapterProgress|SyllabusBox|Quiz|GuidedBlock|QuickCheck|SourceBadge|EconSupplyDemandLab|br|sup|sub'

const errors = []
const warns = []
const stats = []

const cjkCount = (s) => (s.match(/[\u4e00-\u9fa5]/g) || []).length

function checkPilotProse(err, c, core, quickCount) {
  const minBlocks = Math.min(3, c.sections.length)
  const guidedCount = (core.match(/<GuidedBlock\b/g) || []).length
  const badgeCount = (core.match(/<SourceBadge\b/g) || []).length
  if (guidedCount < minBlocks) err(`样板章至少需要 ${minBlocks} 个 <GuidedBlock> 导学情境块，实际 ${guidedCount} 个`)
  if (quickCount < minBlocks) err(`样板章至少需要 ${minBlocks} 个 <QuickCheck> 节内判断卡，实际 ${quickCount} 个`)
  if (badgeCount > 0) err(`图书化章节正文精讲禁止插入打断阅读的 <SourceBadge> 依据标签，实际发现 ${badgeCount} 处`)
  if (c.id === 'econ-02' && !/<EconSupplyDemandLab\b/.test(core)) {
    err('econ-02 样板章需包含 <EconSupplyDemandLab /> 供求与弹性交互沙盘')
  }
  if (core.includes('——')) {
    err('样板章正文精讲禁止使用破折号“——”堆砌连接，请改用冒号、逗号、括号或自然分句')
  }
  if (/^####\s*考点\s*\d+/m.test(core)) {
    err('图书化叙事章节禁止使用机械的“#### 考点 N”四级标题，请改用自然叙事小标题')
  }
  // 剔除多行组件调用块后检查普通自然段加粗密度
  const stripped = core
    .replace(/<QuickCheck[\s\S]*?\/>/g, '')
    .replace(/<EconSupplyDemandLab[\s\S]*?\/>/g, '')
  for (const line of stripped.split('\n')) {
    const t = line.trim()
    if (!t || /^[|#<>:\-*0-9]/.test(t)) continue
    const bolds = (t.match(/\*\*[^*]+\*\*/g) || []).length
    if (bolds > 4) {
      err(`样板章存在单段加粗过多（${bolds} 处，上限 4 处）："${t.slice(0, 32)}…"`)
    }
  }
}

function checkChapter(c) {
  const err = (m) => errors.push(`[${c.id}] ${m}`)
  const file = join(root, chapterFile(c))
  if (!existsSync(file)) return err(`缺少章节文件 ${chapterFile(c)}`), { cjk: 0, isPilot: false }
  const md = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

  const fm = md.match(/^---\n([\s\S]*?)\n---\n/)
  let isPilot = false
  let isBook = false
  if (!fm) err('缺少 frontmatter')
  else {
    if (!new RegExp(`^id:\\s*${c.id}\\s*$`, 'm').test(fm[1])) err(`frontmatter id 应为 ${c.id}`)
    if (!/^edition:\s*2026\s*$/m.test(fm[1])) err('frontmatter edition 应为 2026')
    if (!/^title:\s*.+$/m.test(fm[1])) err('frontmatter 缺少 title')
    isPilot = /^pilot:\s*true\s*$/m.test(fm[1])
    isBook = /^book:\s*true\s*$/m.test(fm[1])
    if (!isPilot) err('frontmatter 需标记 pilot: true')
    if (!isBook) err('frontmatter 需标记 book: true')
  }
  for (const comp of ['ChapterProgress', 'SyllabusBox', 'Quiz']) {
    if (!new RegExp(`<${comp}\\s+id="${c.id}"\\s*/>`).test(md)) err(`缺少组件 <${comp} id="${c.id}" />`)
  }
  const h1 = md.match(/^# .+$/m)
  if (!h1 || !h1[0].includes(`第 ${c.no} 章`)) err(`一级标题应包含“第 ${c.no} 章”`)

  const body = md.replace(/```[\s\S]*?```/g, '')
  const h2 = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim())
  if (JSON.stringify(h2) !== JSON.stringify(H2_BOOK)) {
    err(`二级标题应依次为 ${H2_BOOK.join(' / ')}，实际为 ${h2.join(' / ')}`)
  }

  const coreStart = body.indexOf('## 正文精讲')
  const coreEnd = body.indexOf('## 2026 新增/修改')
  if (coreStart >= 0 && coreEnd > coreStart) {
    const core = body.slice(coreStart, coreEnd)
    const secs = [...core.matchAll(/^### 第(\S+?)节/gm)].length
    if (secs !== c.sections.length) err(`“正文精讲”应有 ${c.sections.length} 个“### 第X节”小标题，实际 ${secs} 个`)
    if (isPilot) checkPilotProse(err, c, core, checkQuickChecks(markdown, md, err))
  }
  const n = cjkCount(body)
  if (n < MIN_CJK[c.subject]) err(`正文汉字 ${n} 个，少于下限 ${MIN_CJK[c.subject]}`)
  const tagRe = new RegExp(`<(?!${ALLOWED_TAGS}|\\/)[a-z][^>]*>`, 'i')
  if (tagRe.test(body.replace(/<!--[\s\S]*?-->/g, ''))) {
    warns.push(`[${c.id}] 正文含有未列入白名单的原始 HTML/组件标签，请确认是否必要`)
  }
  return { cjk: n, isPilot }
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
