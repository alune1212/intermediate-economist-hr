import assert from 'node:assert/strict'
import test from 'node:test'
import { createMarkdownRenderer } from 'vitepress'
import { EDITION } from '../.vitepress/data/chapters.ts'
import { validateChapterMarkdown } from './validate-chapter.mjs'

const markdown = await createMarkdownRenderer(process.cwd(), {}, '/')
markdown.core.ruler.disable('anchor', true)
const chapter = { id: 'econ-02', no: 2, sections: ['需求与供给'] }
const card = (answer, options = "['第一项', '第二项']") =>
  `<QuickCheck :options="${options}" :answer="${answer}" />`
const fixture = ({
  edition = EDITION,
  intro = '<SyllabusBox id="econ-02" />',
  core = ['### 第一节 需求与供给', '<GuidedBlock />', '<EconSupplyDemandLab />', card(1)],
  quiz = '<Quiz id="econ-02" />'
} = {}) => [
  '---\nid: econ-02\ntitle: "第 2 章：需求与供给"\npilot: true\nbook: true',
  `edition: ${edition}\n---`,
  '# 第 2 章 需求与供给',
  '<ChapterProgress id="econ-02" />',
  '## 本章导读', intro,
  '## 核心脉络',
  '## 正文精讲', ...core,
  `## ${edition} 新增/修改`,
  '## 易混对比',
  '## 速记卡',
  '## 自测题', quiz
].join('\n\n')

test('一遍解析识别章节与正文组件，注释和代码围栏中的内容只作示例', () => {
  const source = fixture({
    core: [
      '### 第一节 需求与供给',
      '<GuidedBlock />',
      '<EconSupplyDemandLab />',
      '> ## 引用块的标题\n>\n> ### 第二节 引用块的标题',
      '<!--\n## 注释中的标题\n### 第二节 注释中的标题\n<SourceBadge />\n' + card(99) + '\n-->',
      '~~~vue\n## 围栏中的标题\n<SourceBadge />\n' + card(99) + '\n~~~',
      '行内示例 `' + card(99) + '`',
      card(1)
    ]
  }).replaceAll('\n', '\r\n')
  let parseCount = 0
  const renderer = { parse: (...args) => {
    parseCount++
    return markdown.parse(...args)
  } }
  assert.deepEqual(validateChapterMarkdown(renderer, source, chapter), { errors: [], warnings: [], isPilot: true })
  assert.equal(parseCount, 1)
})

test('假标题和组件不能通过结构校验，旧版年份与扩展标签分别提示', () => {
  const source = fixture({
    edition: EDITION - 1,
    intro: '<!-- <SyllabusBox id="econ-02" /> -->',
    core: [
      '<!--\n### 第一节 假标题\n<GuidedBlock />\n-->',
      '~~~vue\n<EconSupplyDemandLab />\n' + card(1) + '\n~~~',
      '<QuizExtra />'
    ],
    quiz: '<Quiz id="econ-01" />'
  })
  const { errors, warnings } = validateChapterMarkdown(markdown, source, chapter)
  assert.ok(errors.some(message => message.includes(`frontmatter edition 应为 ${EDITION}`)))
  assert.ok(errors.some(message => message.includes(`${EDITION} 新增/修改`)))
  assert.ok(errors.some(message => message.includes('小标题，实际 0 个')))
  assert.ok(errors.some(message => message.includes('缺少组件 <SyllabusBox')))
  assert.ok(errors.some(message => message.includes('缺少组件 <Quiz')))
  assert.ok(errors.some(message => message.includes('至少需要 1 个 <GuidedBlock>')))
  assert.ok(errors.some(message => message.includes('至少需要 1 个 <QuickCheck>')))
  assert.ok(errors.some(message => message.includes('需包含 <EconSupplyDemandLab')))
  assert.equal(warnings.length, 1)
})

test('课堂快测统计只限正文精讲，所有实际快测均检查选项和答案', () => {
  const source = fixture({
    core: ['### 第一节 需求与供给', '<GuidedBlock />', '<EconSupplyDemandLab />', '<SourceBadge />'],
    quiz: ['<Quiz id="econ-02" />', card(99), card(-1), card(0.5), card(0, "['第一项', '']"), card(0, 'makeOptions()')].join('\n\n')
  })
  const { errors } = validateChapterMarkdown(markdown, source, chapter)
  assert.ok(errors.some(message => message.includes('至少需要 1 个 <QuickCheck>')))
  assert.ok(errors.some(message => message.includes('禁止插入打断阅读的 <SourceBadge>')))
  assert.equal(errors.filter(message => message.includes('整数下标')).length, 3)
  assert.equal(errors.filter(message => message.includes('非空字符串')).length, 2)
})

test('报告缺失或非法的 YAML frontmatter', () => {
  const { errors: missing } = validateChapterMarkdown(markdown, '# 第 2 章 需求与供给', chapter)
  assert.ok(missing.includes('缺少 frontmatter'))
  const { errors: malformed } = validateChapterMarkdown(markdown, '---\ntitle: [\n---\n\n# 第 2 章', chapter)
  assert.match(malformed[0], /frontmatter 无法解析/)
})

test('正文仍检查机械标题、破折号和自然段的加粗密度', () => {
  const source = fixture({
    core: [
      '### 第一节 需求与供给', '#### 考点 1',
      '正文——普通段落 **甲**、**乙**、**丙**、**丁**、**戊**。',
      '- 列表 **甲**、**乙**、**丙**、**丁**、**戊**。',
      '<GuidedBlock />', '<EconSupplyDemandLab />', card(1)
    ]
  })
  const { errors } = validateChapterMarkdown(markdown, source, chapter)
  assert.ok(errors.some(message => message.includes('禁止使用机械的')))
  assert.ok(errors.some(message => message.includes('禁止使用破折号')))
  assert.equal(errors.filter(message => message.includes('单段加粗过多')).length, 1)
})
