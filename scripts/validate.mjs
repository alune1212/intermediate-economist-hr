// 内容校验：章节文件结构、自测题格式与题量
// 用法：node scripts/validate.mjs [--only hr-03,econ-01] [--quiet]
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chapters, chapterFile } from '../.vitepress/data/chapters.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const onlyArg = args.find((a) => a.startsWith('--only'))
const only = onlyArg ? (onlyArg.includes('=') ? onlyArg.split('=')[1] : args[args.indexOf(onlyArg) + 1]).split(',') : null
const quiet = args.includes('--quiet')

const H2 = ['本章定位', '知识框架', '核心考点精讲', '2026 新增/修改', '易混对比', '速记卡', '自测题']
const MIN_CJK = { hr: 3000, econ: 2500 }
const MIN_Q = { hr: { single: 6, multi: 3, case: 1 }, econ: { single: 6, multi: 4, case: 0 } }

const errors = []
const warns = []
const seenIds = new Set()
const stats = []

const cjkCount = (s) => (s.match(/[\u4e00-\u9fa5]/g) || []).length

function checkChapter(c) {
  const err = (m) => errors.push(`[${c.id}] ${m}`)
  const file = join(root, chapterFile(c))
  if (!existsSync(file)) return err(`缺少章节文件 ${chapterFile(c)}`)
  const md = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

  const fm = md.match(/^---\n([\s\S]*?)\n---\n/)
  if (!fm) err('缺少 frontmatter')
  else {
    if (!new RegExp(`^id:\\s*${c.id}\\s*$`, 'm').test(fm[1])) err(`frontmatter id 应为 ${c.id}`)
    if (!/^edition:\s*2026\s*$/m.test(fm[1])) err('frontmatter edition 应为 2026')
    if (!/^title:\s*.+$/m.test(fm[1])) err('frontmatter 缺少 title')
  }
  for (const comp of ['ChapterProgress', 'SyllabusBox', 'Quiz']) {
    if (!new RegExp(`<${comp}\\s+id="${c.id}"\\s*/>`).test(md)) err(`缺少组件 <${comp} id="${c.id}" />`)
  }
  const h1 = md.match(/^# .+$/m)
  if (!h1 || !h1[0].includes(`第 ${c.no} 章`)) err(`一级标题应包含“第 ${c.no} 章”`)

  const body = md.replace(/```[\s\S]*?```/g, '')
  const h2 = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim())
  if (JSON.stringify(h2) !== JSON.stringify(H2)) err(`二级标题应依次为 ${H2.join(' / ')}，实际为 ${h2.join(' / ')}`)

  const coreStart = body.indexOf('## 核心考点精讲')
  const coreEnd = body.indexOf('## 2026 新增/修改')
  if (coreStart >= 0 && coreEnd > coreStart) {
    const core = body.slice(coreStart, coreEnd)
    const secs = [...core.matchAll(/^### 第(\S+?)节/gm)].length
    if (secs !== c.sections.length) err(`“核心考点精讲”应有 ${c.sections.length} 个“### 第X节”小标题，实际 ${secs} 个`)
  }
  const n = cjkCount(body)
  if (n < MIN_CJK[c.subject]) err(`正文汉字 ${n} 个，少于下限 ${MIN_CJK[c.subject]}`)
  if (/<(?!ChapterProgress|SyllabusBox|Quiz|br|sup|sub|\/)[a-z][^>]*>/i.test(body.replace(/<!--[\s\S]*?-->/g, ''))) {
    warns.push(`[${c.id}] 正文含有原始 HTML 标签，请确认是否必要`)
  }
  return n
}

function checkOptions(prefix, q, wantOpts, minAns, maxAns) {
  const err = (m) => errors.push(`${prefix} ${m}`)
  if (!Array.isArray(q.options) || q.options.length !== wantOpts) err(`选项应为 ${wantOpts} 个`)
  if (!Array.isArray(q.answer) || q.answer.length < minAns || q.answer.length > maxAns) err(`答案个数应在 ${minAns}–${maxAns} 之间`)
  else {
    if (new Set(q.answer).size !== q.answer.length) err('答案有重复下标')
    if (q.answer.some((a) => !Number.isInteger(a) || a < 0 || a >= (q.options?.length ?? 0))) err('答案下标越界')
  }
  if (!q.stem || q.stem.length < 8) err('题干过短')
  if (!q.explain || cjkCount(q.explain) < 15) err('解析过短（至少 15 个汉字）')
  if (Array.isArray(q.options) && q.options.some((o) => !o || /^[A-E][.、．]/.test(o))) err('选项为空或带了 A./B. 前缀（前端会自动加字母）')
}

function checkQuiz(c) {
  const err = (m) => errors.push(`[${c.id}/quiz] ${m}`)
  const file = join(root, 'data', 'quizzes', `${c.id}.json`)
  if (!existsSync(file)) return err(`缺少题目文件 data/quizzes/${c.id}.json`), 0
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    return err(`JSON 解析失败：${e.message}`), 0
  }
  if (data.id !== c.id) err(`id 应为 ${c.id}`)
  if (!Array.isArray(data.questions)) return err('缺少 questions 数组'), 0
  const count = { single: 0, multi: 0, case: 0 }
  let units = 0
  for (const q of data.questions) {
    const p = `[${c.id}/${q.id ?? '?'}]`
    if (!q.id || !q.id.startsWith(c.id + '-')) errors.push(`${p} 题目 id 必须以 ${c.id}- 开头`)
    if (seenIds.has(q.id)) errors.push(`${p} 题目 id 重复`)
    seenIds.add(q.id)
    if (q.type === 'single') checkOptions(p, q, 4, 1, 1), count.single++, units++
    else if (q.type === 'multi') checkOptions(p, q, 5, 2, 4), count.multi++, units++
    else if (q.type === 'case') {
      count.case++
      if (!q.material || cjkCount(q.material) < 50) errors.push(`${p} 案例材料过短（至少 50 个汉字）`)
      if (!Array.isArray(q.items) || q.items.length < 2 || q.items.length > 5) errors.push(`${p} 案例小题应为 2–5 道`)
      for (const it of q.items ?? []) {
        const ip = `[${c.id}/${it.id ?? '?'}]`
        if (!it.id || !it.id.startsWith(q.id + '-')) errors.push(`${ip} 小题 id 必须以 ${q.id}- 开头`)
        if (seenIds.has(it.id)) errors.push(`${ip} 题目 id 重复`)
        seenIds.add(it.id)
        checkOptions(ip, it, 4, 1, 4)
        units++
      }
    } else errors.push(`${p} 未知题型 ${q.type}`)
  }
  const min = MIN_Q[c.subject]
  for (const k of Object.keys(min)) if (count[k] < min[k]) err(`${k} 题 ${count[k]} 道，少于下限 ${min[k]}`)
  return units
}

const targets = chapters.filter((c) => !only || only.includes(c.id))
if (only && targets.length !== only.length) errors.push(`--only 中有未知章节 id：${only.join(',')}`)
for (const c of targets) {
  const cjk = checkChapter(c)
  const q = checkQuiz(c)
  stats.push({ id: c.id, cjk: cjk ?? 0, q })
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
