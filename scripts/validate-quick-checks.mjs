// 用站点的 Markdown 和 Vue 解析器核验真实课堂快测，跳过代码示例及注释。
import { parse } from '@vue/compiler-dom'
import { stripFrontmatter, tokenizeActiveHtml } from './build-audit-utils.mjs'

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

export function checkQuickChecks(markdown, source, reportError) {
  const tokens = markdown.parse(stripFrontmatter(source), {})
  let inCore = false
  let coreCount = 0
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open' && token.level === 0 && ['h1', 'h2'].includes(token.tag)) {
      inCore = token.tag === 'h2' && tokens[i + 1]?.content === '正文精讲'
    }
    for (const part of token.children ?? [token]) {
      if (part.type !== 'html_inline' && part.type !== 'html_block') continue
      for (const tag of tokenizeActiveHtml(part.content)) {
        if (tag.type !== 'open' || tag.tag !== 'quickcheck') continue
        if (inCore) coreCount++
        checkCard(part.content, tag, reportError)
      }
    }
  }
  return coreCount
}
