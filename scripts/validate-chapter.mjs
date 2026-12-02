import { parse } from '@vue/compiler-dom'
import { EDITION } from '../.vitepress/data/chapters.ts'
import { tokenizeActiveHtml } from './build-audit-utils.mjs'

const CORE_HEADING = '正文精讲'
const BOOK_HEADINGS = ['本章导读', '核心脉络', CORE_HEADING, `${EDITION} 新增/修改`, '易混对比', '速记卡', '自测题']
const REQUIRED_COMPONENTS = ['ChapterProgress', 'SyllabusBox', 'Quiz']
const ALLOWED_COMPONENTS = new Set([...REQUIRED_COMPONENTS, 'GuidedBlock', 'QuickCheck', 'SourceBadge', 'EconSupplyDemandLab'])
const ALLOWED_HTML = new Set(['br', 'sup', 'sub'])

function checkCard(html, tag, reportError) {
  const label = `<QuickCheck> ${tag.attrs.get('title') ?? '课堂快测'}`
  const startTag = html.slice(tag.index, tag.endIndex)
  let element
  try {
    element = parse(tag.selfClosing ? startTag : startTag + '</QuickCheck>', { prefixIdentifiers: true }).children[0]
  } catch {
    reportError(`${label} 的组件属性无法解析`)
    return
  }
  const binding = name => element.props.find(p => p.name === 'bind' && p.arg?.content === name)?.exp?.ast
  const options = binding('options')
  const answer = binding('answer')
  if (options?.type !== 'ArrayExpression' || options.elements.length < 2 ||
      !options.elements.every(item => item?.type === 'StringLiteral' && item.value.trim())) {
    reportError(`${label} 的选项应为至少包含两个非空字符串的数组`)
  } else if (answer?.type !== 'NumericLiteral' || !Number.isInteger(answer.value) ||
      answer.value < 0 || answer.value >= options.elements.length) {
    reportError(`${label} 的答案应为 0 至 ${options.elements.length - 1} 的整数下标`)
  }
}

/** 只解析一次讲义，以实际顶层标题和启用的组件校验章节结构及课堂快测。 */
export function validateChapterMarkdown(markdown, source, chapter) {
  const env = {}
  const errors = []
  const warnings = []
  const reportError = message => errors.push(message)
  let tokens
  try {
    tokens = markdown.parse(source, env)
  } catch (error) {
    reportError(error.name === 'YAMLException' ? `frontmatter 无法解析：${error.reason}` : `Markdown 无法解析：${error.message}`)
    return { errors, warnings, isPilot: false }
  }

  const fm = env.frontmatter
  const isPilot = fm?.pilot === true
  if (env.content === source) {
    reportError('缺少 frontmatter')
  } else {
    if (fm?.id !== chapter.id) reportError(`frontmatter id 应为 ${chapter.id}`)
    if (fm?.edition !== EDITION) reportError(`frontmatter edition 应为 ${EDITION}`)
    if (typeof fm?.title !== 'string' || !fm.title.trim()) reportError('frontmatter 缺少 title')
    if (!isPilot) reportError('frontmatter 需标记 pilot: true')
    if (fm?.book !== true) reportError('frontmatter 需标记 book: true')
  }

  const lines = env.content.split(/\r\n|\n|\r/)
  const required = new Set(REQUIRED_COMPONENTS)
  const coreComponents = new Map()
  const h2 = []
  let h1
  let inCore = false
  let sections = 0
  let hasDash = false
  let hasNumberedPoint = false
  let hasUnknownTag = false
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const heading = tokens[i + 1]?.content.trim() ?? ''
      if (token.level === 0) {
        if (token.tag === 'h1') {
          h1 ??= heading
          inCore = false
        } else if (token.tag === 'h2') {
          h2.push(heading)
          inCore = heading === CORE_HEADING
        } else if (inCore && token.tag === 'h3' && /^第\S+?节/.test(heading)) {
          sections++
        }
      }
      if (inCore && token.tag === 'h4' && /^考点\s*\d+/.test(heading)) hasNumberedPoint = true
    }
    if (inCore && isPilot && token.type === 'inline') {
      if (token.children.some(part => part.type !== 'html_inline' && part.content.includes('——'))) hasDash = true
      if (tokens[i - 1]?.type === 'paragraph_open' && token.map) {
        for (const line of lines.slice(...token.map)) {
          const text = line.trim()
          if (!text || /^[|#<>:\-*0-9]/.test(text)) continue
          const bolds = (text.match(/\*\*[^*]+\*\*/g) ?? []).length
          if (bolds > 4) {
            reportError(`样板章存在单段加粗过多（${bolds} 处，上限 4 处）："${text.slice(0, 32)}…"`)
          }
        }
      }
    }
    for (const part of token.children ?? [token]) {
      if (part.type !== 'html_inline' && part.type !== 'html_block') continue
      for (const tag of tokenizeActiveHtml(part.content)) {
        if (tag.type !== 'open') continue
        const name = part.content.slice(tag.index + 1, tag.index + 1 + tag.tag.length)
        if (!ALLOWED_COMPONENTS.has(name) && !ALLOWED_HTML.has(tag.tag)) hasUnknownTag = true
        if (tag.attrs.get('id') === chapter.id) required.delete(name)
        if (inCore) coreComponents.set(name, (coreComponents.get(name) ?? 0) + 1)
        if (name === 'QuickCheck') checkCard(part.content, tag, reportError)
      }
    }
  }

  for (const name of required) reportError(`缺少组件 <${name} id="${chapter.id}" />`)
  if (!h1?.includes(`第 ${chapter.no} 章`)) reportError(`一级标题应包含“第 ${chapter.no} 章”`)
  if (h2.length !== BOOK_HEADINGS.length || h2.some((heading, i) => heading !== BOOK_HEADINGS[i])) {
    reportError(`二级标题应依次为 ${BOOK_HEADINGS.join(' / ')}，实际为 ${h2.join(' / ')}`)
  }
  if (h2.includes(CORE_HEADING)) {
    if (sections !== chapter.sections.length) {
      reportError(`“正文精讲”应有 ${chapter.sections.length} 个“### 第X节”小标题，实际 ${sections} 个`)
    }
    if (isPilot) {
      const min = Math.min(3, chapter.sections.length)
      const guided = coreComponents.get('GuidedBlock') ?? 0
      const quick = coreComponents.get('QuickCheck') ?? 0
      const badges = coreComponents.get('SourceBadge') ?? 0
      if (guided < min) reportError(`样板章至少需要 ${min} 个 <GuidedBlock> 导学情境块，实际 ${guided} 个`)
      if (quick < min) reportError(`样板章至少需要 ${min} 个 <QuickCheck> 节内判断卡，实际 ${quick} 个`)
      if (badges > 0) reportError(`图书化章节正文精讲禁止插入打断阅读的 <SourceBadge> 依据标签，实际发现 ${badges} 处`)
      if (chapter.id === 'econ-02' && !coreComponents.has('EconSupplyDemandLab')) {
        reportError('econ-02 样板章需包含 <EconSupplyDemandLab /> 供求与弹性交互沙盘')
      }
      if (hasDash) reportError('样板章正文精讲禁止使用破折号“——”堆砌连接，请改用冒号、逗号、括号或自然分句')
      if (hasNumberedPoint) reportError('图书化叙事章节禁止使用机械的“#### 考点 N”四级标题，请改用自然叙事小标题')
    }
  }
  if (hasUnknownTag) warnings.push('正文含有未列入白名单的原始 HTML/组件标签，请确认是否必要')
  return { errors, warnings, isPilot }
}
