// 构建产物静态审计辅助工具：无注释干扰的 HTML/JS AST 扫描、真实入口与预加载唯一性核验、DOM 层级速记卡审计
import ts from 'typescript'

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
])

const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'xmp', 'iframe', 'noembed'])
const P_AUTO_CLOSE_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'div',
  'dl',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul'
])
const FIRST_BLOCK_STOP_TAGS = new Set([
  'ul',
  'ol',
  'blockquote',
  'table',
  'details',
  'div',
  'pre',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6'
])
const NESTED_MD_CONTAINER_TAGS = new Set(['blockquote', 'ul', 'ol', 'li', 'table', 'details'])
const EXECUTABLE_SCRIPT_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript'])

function decodeBasicEntities(str) {
  return str
    .replace(/&#91;|&#x5b;/gi, '[')
    .replace(/&#93;|&#x5d;/gi, ']')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
}

/** 解析真实 HTML 开标签属性表，引号内 `>` 安全支持，杜绝 data-src / data-href 伪装 */
export function parseHtmlAttrs(attrSource) {
  const map = new Map()
  const attrRe = /(?:^|\s)([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const m of attrSource.matchAll(attrRe)) {
    map.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '')
  }
  return map
}

function findTagEnd(html, startIdx) {
  let quote = ''
  for (let i = startIdx; i < html.length; i++) {
    const ch = html[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

/**
 * 按 HTML 规范顺序扫描有效标签与文本节点：
 * - 完整跳过 `<!-- ... -->` 注释与 `<template>` 惰性子树；
 * - 将 `<script>` / `<style>` / `<textarea>` 等视为原始文本元素，内部字符串绝不误判为 HTML 标签。
 */
export function tokenizeActiveHtml(html) {
  const tokens = []
  let i = 0
  let templateDepth = 0

  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt < 0) {
      if (templateDepth === 0 && i < html.length) {
        tokens.push({ type: 'text', text: html.slice(i), index: i })
      }
      break
    }

    if (lt > i && templateDepth === 0) {
      tokens.push({ type: 'text', text: html.slice(i, lt), index: i })
    }

    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4)
      i = endComment >= 0 ? endComment + 3 : html.length
      continue
    }

    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const gt = html.indexOf('>', lt + 2)
      i = gt >= 0 ? gt + 1 : html.length
      continue
    }

    if (html[lt + 1] === '/') {
      const gt = html.indexOf('>', lt + 2)
      if (gt < 0) break
      const closeName = html
        .slice(lt + 2, gt)
        .trim()
        .split(/\s+/)[0]
        ?.toLowerCase()
      if (closeName === 'template') {
        templateDepth = Math.max(0, templateDepth - 1)
      } else if (closeName && templateDepth === 0) {
        tokens.push({ type: 'close', tag: closeName, index: lt, endIndex: gt + 1 })
      }
      i = gt + 1
      continue
    }

    const nameMatch = html.slice(lt + 1).match(/^([a-zA-Z][a-zA-Z0-9:-]*)/)
    if (!nameMatch) {
      if (templateDepth === 0) {
        tokens.push({ type: 'text', text: '<', index: lt })
      }
      i = lt + 1
      continue
    }

    const tag = nameMatch[1].toLowerCase()
    const gt = findTagEnd(html, lt + 1 + nameMatch[1].length)
    if (gt < 0) break

    const rawAttrSlice = html.slice(lt + 1 + nameMatch[1].length, gt)
    const selfClosing = /\/\s*$/.test(rawAttrSlice) || VOID_TAGS.has(tag)
    const attrs = parseHtmlAttrs(rawAttrSlice.replace(/\/\s*$/, ''))

    if (tag === 'template') {
      if (!selfClosing) templateDepth++
      i = gt + 1
      continue
    }

    if (RAW_TEXT_TAGS.has(tag) && !selfClosing) {
      const closeRe = new RegExp(`<\\/${tag}(?=[\\s>/])[^>]*>`, 'ig')
      closeRe.lastIndex = gt + 1
      const closeMatch = closeRe.exec(html)
      const contentEnd = closeMatch ? closeMatch.index : html.length
      const afterClose = closeMatch ? closeMatch.index + closeMatch[0].length : html.length

      if (templateDepth === 0) {
        tokens.push({ type: 'open', tag, attrs, selfClosing: false, index: lt, endIndex: gt + 1 })
        tokens.push({ type: 'rawtext', tag, text: html.slice(gt + 1, contentEnd), index: gt + 1 })
        tokens.push({ type: 'close', tag, index: contentEnd, endIndex: afterClose })
      }
      i = afterClose
      continue
    }

    if (templateDepth === 0) {
      tokens.push({ type: 'open', tag, attrs, selfClosing, index: lt, endIndex: gt + 1 })
    }
    i = gt + 1
  }

  return tokens
}

function hasClassToken(attrs, className) {
  const cls = attrs.get('class') ?? ''
  return cls.split(/\s+/).includes(className)
}

function hasNestedMarkdownAncestor(elStack) {
  for (const el of elStack) {
    if (NESTED_MD_CONTAINER_TAGS.has(el.tag)) return true
    if (hasClassToken(el.attrs, 'custom-block') || hasClassToken(el.attrs, 'ehr-table-wrap')) return true
  }
  return false
}

export function stripFrontmatter(mdSource) {
  return mdSource.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
}

/**
 * 使用纯净 Markdown 渲染器独立统计（禁用默认 anchor 规则以避免重复显式 ID 抛错及锚点节点干扰）：
 * - expectedConverted：顶层 `## 速记卡` 直属无序列表首块段落的未转义待办项数；
 * - expectedEscapedLiteral：直属无序列表首块段落显式反斜杠转义（`\[ ] `）项数；
 * - expectedWrappedLeadingBracket：剥离外层 `[ ] ` 后正文仍以 `[ ]` 起始的极端合法条目数。
 */
export function analyzeRawFlashcardTokens(rawMd, mdSource) {
  const rulesToBypass = ['anchor', 'task_list', 'ehr_flashcard_checklist', 'ehr_table_wrap']
  const ruler = rawMd.core?.ruler
  const reenable = []
  if (ruler?.__rules__) {
    for (const r of ruler.__rules__) {
      if (rulesToBypass.includes(r.name) && r.enabled) {
        reenable.push(r.name)
      }
    }
    ruler.disable(rulesToBypass, true)
  }
  let tokens
  try {
    tokens = rawMd.parse(stripFrontmatter(mdSource), {})
  } finally {
    if (reenable.length > 0) ruler.enable(reenable, true)
  }
  let inSection = false
  let inTopBullet = false
  let currentItem = null
  let expectedConverted = 0
  let expectedEscapedLiteral = 0
  let expectedWrappedLeadingBracket = 0

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (tok.type === 'heading_open' && tok.level === 0 && (tok.tag === 'h1' || tok.tag === 'h2')) {
      const next = tokens[i + 1]
      const text =
        next && next.type === 'inline'
          ? (next.children ?? [])
              .filter((c) => c.type === 'text' || c.type === 'code_inline')
              .map((c) => c.content)
              .join('')
              .replace(/\s+/g, ' ')
              .trim()
          : ''
      inSection = tok.tag === 'h2' && text === '速记卡'
      continue
    }
    if (!inSection) continue

    if (tok.type === 'bullet_list_open' && tok.level === 0) {
      inTopBullet = true
      continue
    }
    if (tok.type === 'bullet_list_close' && tok.level === 0) {
      inTopBullet = false
      continue
    }
    if (!inTopBullet) continue

    if (tok.type === 'list_item_open' && tok.level === 1) {
      currentItem = { seenFirstBlock: false, inFirstParagraph: false }
      continue
    }
    if (tok.type === 'list_item_close' && tok.level === 1) {
      currentItem = null
      continue
    }
    if (!currentItem) continue

    if (tok.level === 2 && tok.nesting >= 0) {
      if (!currentItem.seenFirstBlock && tok.type === 'paragraph_open') {
        currentItem.inFirstParagraph = true
      }
      currentItem.seenFirstBlock = true
      continue
    }
    if (tok.type === 'paragraph_close' && tok.level === 2) {
      currentItem.inFirstParagraph = false
      continue
    }
    if (tok.type === 'inline' && tok.level === 3 && currentItem.inFirstParagraph) {
      const first = tok.children?.[0]
      if (/^\[([ xX])\]\s+/.test(tok.content) && first?.type === 'text' && /^\[([ xX])\]\s+/.test(first.content)) {
        expectedConverted++
        const rest = first.content.replace(/^\[([ xX])\]\s+/, '')
        if (/^\[([ xX])\](?:\s|$)/.test(rest)) {
          expectedWrappedLeadingBracket++
        }
      } else if (/^\\\[([ xX])\\?\](?:\s|$)/.test(tok.content)) {
        expectedEscapedLiteral++
      }
    }
  }
  return { expectedConverted, expectedEscapedLiteral, expectedWrappedLeadingBracket }
}

/**
 * 基于真实 HTML 元素父子栈审计章节页面中的 `#速记卡`：
 * 1) 校验全页唯一 `id="速记卡"` 且位于非嵌套容器内的顶层 `<h2>`；
 * 2) 严格以该 `<h2>` 所在父元素深度 `sectionRootDepth` 判定同级 `<h1>/<h2>` 边界（`::: tip` 自定义容器、引用块、列表内 `<h2>` 绝不提前截断）；
 * 3) 仅审计同级直属 `<ul> > <li>` 首块，排除合法嵌套子列表误报，同时捕获 `<label>` 紧前及 `.ehr-flashcard-text` 内残留（含裸 `[ ]`）。
 */
export function auditFlashcardHtml(html) {
  const tokens = tokenizeActiveHtml(html)
  const elStack = []
  let activeFlashcardIdCount = 0
  let topLevelHeadingFound = false
  let inFlashcardSection = false
  let sectionRootDepth = -1
  let pageCheckCount = 0
  let sectionCheckCount = 0
  let malformedWrappedItems = 0
  let unconvertedTopLiPrefixCount = 0
  let wrappedResidualPrefixCount = 0

  let activeTopLi = null

  function finalizeTopLi(li) {
    if (!li) return
    if (li.isFlashcardLi) {
      if (!li.hasLabel || !li.hasCheck || !li.hasTextSpan) {
        malformedWrappedItems++
      }
      const preText = decodeBasicEntities(li.preLabelText).trim()
      const spanText = decodeBasicEntities(li.spanText)
      if (preText.length > 0 || /^\s*\[[ xX]\](?:\s|$)/.test(spanText)) {
        wrappedResidualPrefixCount++
      }
    } else {
      const rawLead = decodeBasicEntities(li.firstBlockText)
      if (/^\s*\[[ xX]\](?:\s|$)/.test(rawLead)) {
        unconvertedTopLiPrefixCount++
      }
    }
  }

  for (const tok of tokens) {
    if (tok.type === 'open') {
      // HTML5 隐式闭合：<p> 遇到块级元素开启自动闭合；同级 <li> 开启自动闭合上一 <li>
      if (P_AUTO_CLOSE_TAGS.has(tok.tag) && elStack.length > 0 && elStack[elStack.length - 1].tag === 'p') {
        const closingFirstP =
          activeTopLi &&
          activeTopLi.inFirstParagraph &&
          elStack.length === sectionRootDepth + 3 &&
          elStack[sectionRootDepth]?.tag === 'ul' &&
          elStack[sectionRootDepth + 1]?.tag === 'li'
        elStack.pop()
        if (closingFirstP) {
          activeTopLi.inFirstParagraph = false
          activeTopLi.firstBlockDone = true
        }
      }

      if (tok.tag === 'li' && elStack.length > 0 && elStack[elStack.length - 1].tag === 'li') {
        const closingTop =
          inFlashcardSection && elStack.length === sectionRootDepth + 2 && elStack[sectionRootDepth]?.tag === 'ul'
        elStack.pop()
        if (closingTop && activeTopLi) {
          finalizeTopLi(activeTopLi)
          activeTopLi = null
        }
      }

      if (tok.attrs.get('id') === '速记卡') {
        activeFlashcardIdCount++
      }

      const isFlashcardCheck =
        tok.tag === 'input' &&
        (tok.attrs.get('type') ?? '').toLowerCase() === 'checkbox' &&
        hasClassToken(tok.attrs, 'ehr-flashcard-check')

      if (isFlashcardCheck) {
        pageCheckCount++
        if (inFlashcardSection) sectionCheckCount++
      }

      if (tok.tag === 'h1' || tok.tag === 'h2') {
        if (inFlashcardSection && elStack.length === sectionRootDepth) {
          finalizeTopLi(activeTopLi)
          activeTopLi = null
          inFlashcardSection = false
          sectionRootDepth = -1
        }
        if (tok.tag === 'h2' && tok.attrs.get('id') === '速记卡' && !hasNestedMarkdownAncestor(elStack)) {
          topLevelHeadingFound = true
          inFlashcardSection = true
          sectionRootDepth = elStack.length
        }
      }

      if (inFlashcardSection) {
        const isTopUl = elStack.length === sectionRootDepth + 1 && elStack[sectionRootDepth]?.tag === 'ul'
        const isDirectInsideTopLi =
          elStack.length === sectionRootDepth + 2 &&
          elStack[sectionRootDepth]?.tag === 'ul' &&
          elStack[sectionRootDepth + 1]?.tag === 'li'

        if (tok.tag === 'li' && isTopUl) {
          finalizeTopLi(activeTopLi)
          activeTopLi = {
            isFlashcardLi: hasClassToken(tok.attrs, 'ehr-flashcard-li'),
            firstBlockDone: false,
            inFirstParagraph: false,
            seenDirectParagraph: false,
            labelDepth: 0,
            spanDepth: 0,
            hasLabel: false,
            hasCheck: false,
            hasTextSpan: false,
            preLabelText: '',
            spanText: '',
            firstBlockText: ''
          }
        } else if (activeTopLi && !activeTopLi.firstBlockDone) {
          if (isDirectInsideTopLi && FIRST_BLOCK_STOP_TAGS.has(tok.tag)) {
            activeTopLi.firstBlockDone = true
          } else if (isDirectInsideTopLi && tok.tag === 'p') {
            if (!activeTopLi.seenDirectParagraph && activeTopLi.firstBlockText.trim() === '' && !activeTopLi.hasLabel) {
              activeTopLi.seenDirectParagraph = true
              activeTopLi.inFirstParagraph = true
            } else {
              activeTopLi.firstBlockDone = true
            }
          } else if (elStack.length >= sectionRootDepth + 2) {
            if (tok.tag === 'label' && hasClassToken(tok.attrs, 'ehr-flashcard-item') && activeTopLi.labelDepth === 0) {
              activeTopLi.hasLabel = true
              activeTopLi.labelDepth = 1
            } else if (activeTopLi.labelDepth > 0 && tok.tag === 'label' && !tok.selfClosing) {
              activeTopLi.labelDepth++
            }

            if (isFlashcardCheck && activeTopLi.labelDepth > 0) {
              activeTopLi.hasCheck = true
            }

            if (
              activeTopLi.labelDepth > 0 &&
              tok.tag === 'span' &&
              hasClassToken(tok.attrs, 'ehr-flashcard-text') &&
              activeTopLi.spanDepth === 0
            ) {
              activeTopLi.hasTextSpan = true
              activeTopLi.spanDepth = 1
            } else if (activeTopLi.spanDepth > 0 && tok.tag === 'span' && !tok.selfClosing) {
              activeTopLi.spanDepth++
            }
          }
        }
      }

      if (!tok.selfClosing) {
        elStack.push({ tag: tok.tag, attrs: tok.attrs })
      }
    } else if (tok.type === 'close') {
      if (activeTopLi) {
        if (tok.tag === 'span' && activeTopLi.spanDepth > 0) {
          activeTopLi.spanDepth--
        }
        if (tok.tag === 'label' && activeTopLi.labelDepth > 0) {
          activeTopLi.labelDepth--
        }
      }

      let lastIdx = -1
      for (let k = elStack.length - 1; k >= 0; k--) {
        if (elStack[k].tag === tok.tag) {
          lastIdx = k
          break
        }
      }

      if (lastIdx >= 0) {
        if (
          activeTopLi &&
          activeTopLi.inFirstParagraph &&
          sectionRootDepth >= 0 &&
          lastIdx <= sectionRootDepth + 2 &&
          elStack[sectionRootDepth + 2]?.tag === 'p'
        ) {
          activeTopLi.inFirstParagraph = false
          activeTopLi.firstBlockDone = true
        }

        const closingTopLi =
          inFlashcardSection &&
          lastIdx <= sectionRootDepth + 1 &&
          elStack[sectionRootDepth]?.tag === 'ul' &&
          elStack[sectionRootDepth + 1]?.tag === 'li'

        elStack.splice(lastIdx)

        if (closingTopLi && activeTopLi) {
          finalizeTopLi(activeTopLi)
          activeTopLi = null
        }

        if (inFlashcardSection && elStack.length < sectionRootDepth) {
          finalizeTopLi(activeTopLi)
          activeTopLi = null
          inFlashcardSection = false
          sectionRootDepth = -1
        }
      }
    } else if (tok.type === 'text' && inFlashcardSection && activeTopLi && !activeTopLi.firstBlockDone) {
      const inTopLiSubtree =
        elStack.length >= sectionRootDepth + 2 &&
        elStack[sectionRootDepth]?.tag === 'ul' &&
        elStack[sectionRootDepth + 1]?.tag === 'li'

      if (inTopLiSubtree) {
        if (activeTopLi.spanDepth > 0) {
          activeTopLi.spanText += tok.text
        } else if (activeTopLi.labelDepth === 0 && !activeTopLi.hasLabel) {
          activeTopLi.preLabelText += tok.text
          activeTopLi.firstBlockText += tok.text
        }
      }
    }
  }

  finalizeTopLi(activeTopLi)

  return {
    activeFlashcardIdCount,
    topLevelHeadingFound,
    pageCheckCount,
    sectionCheckCount,
    malformedWrappedItems,
    unconvertedTopLiPrefixCount,
    wrappedResidualPrefixCount
  }
}

/** 用 TypeScript AST 提取 JS 模块中的所有静态相对导入与再导出 */
export function extractStaticRelativeImports(code, fileName = 'chunk.js') {
  const sf = ts.createSourceFile(fileName, code, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS)
  const specifiers = []
  for (const stmt of sf.statements) {
    if (
      (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteral(stmt.moduleSpecifier)
    ) {
      const spec = stmt.moduleSpecifier.text
      if (spec.startsWith('.') && spec.endsWith('.js')) {
        specifiers.push(spec)
      }
    }
  }
  return specifiers
}

/**
 * 通过 TypeScript AST 校验主启动入口脚本的真实可执行语法结构（忽略所有注释）：
 * - 存在属性声明 `name: "VitePressApp"`；
 * - 存在 `.lean.js` 字符串替换与动态 `import(...)` 调用；
 * - 存在 `.mount("#app")` 调用表达式。
 */
export function isValidVitePressAppEntry(code) {
  if (typeof code !== 'string' || !code.trim()) return false
  let sf
  try {
    sf = ts.createSourceFile('app-entry.js', code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS)
  } catch {
    return false
  }
  if (sf.statements.length === 0) return false

  let hasAppNameProp = false
  let hasLeanReplaceCall = false
  let hasDynamicImport = false
  let hasMountAppCall = false

  function visit(node) {
    if (
      ts.isPropertyAssignment(node) &&
      ((ts.isIdentifier(node.name) && node.name.text === 'name') ||
        (ts.isStringLiteral(node.name) && node.name.text === 'name')) &&
      ts.isStringLiteralLike(node.initializer) &&
      node.initializer.text === 'VitePressApp'
    ) {
      hasAppNameProp = true
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length >= 1) {
        hasDynamicImport = true
      } else if (ts.isPropertyAccessExpression(node.expression)) {
        const method = node.expression.name.text
        if (
          method === 'mount' &&
          node.arguments.length >= 1 &&
          ts.isStringLiteralLike(node.arguments[0]) &&
          node.arguments[0].text === '#app'
        ) {
          hasMountAppCall = true
        } else if (
          method === 'replace' &&
          node.arguments.length >= 2 &&
          ts.isStringLiteralLike(node.arguments[1]) &&
          node.arguments[1].text === '.lean.js'
        ) {
          hasLeanReplaceCall = true
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return hasAppNameProp && hasLeanReplaceCall && hasDynamicImport && hasMountAppCall
}

export function hasAstIdentifier(code, identifierName) {
  if (typeof code !== 'string' || !code.trim()) return false
  let sf
  try {
    sf = ts.createSourceFile('chunk.js', code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS)
  } catch {
    return false
  }
  let found = false
  function visit(node) {
    if (found) return
    if (ts.isIdentifier(node) && node.text === identifierName) {
      found = true
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return found
}

/** 从元数据脚本的 AST 中提取顶层 `window.__VP_HASH_MAP__ = JSON.parse("...")` 赋值。 */
export function extractExecutableHashMaps(scriptCode) {
  const maps = []
  let sf
  try {
    sf = ts.createSourceFile('inline-script.js', scriptCode, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS)
  } catch {
    return maps
  }

  function checkExpr(expr) {
    if (!ts.isBinaryExpression(expr) || expr.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return
    const left = expr.left
    const isWindowHashMap =
      ts.isPropertyAccessExpression(left) &&
      ts.isIdentifier(left.expression) &&
      (left.expression.text === 'window' || left.expression.text === 'globalThis') &&
      left.name.text === '__VP_HASH_MAP__'
    if (!isWindowHashMap) return

    const right = expr.right
    if (
      ts.isCallExpression(right) &&
      ts.isPropertyAccessExpression(right.expression) &&
      ts.isIdentifier(right.expression.expression) &&
      right.expression.expression.text === 'JSON' &&
      right.expression.name.text === 'parse' &&
      right.arguments.length === 1 &&
      ts.isStringLiteral(right.arguments[0])
    ) {
      try {
        const parsed = JSON.parse(right.arguments[0].text)
        if (parsed && typeof parsed === 'object') maps.push(parsed)
      } catch {
        // 非法 JSON 不计入有效赋值
      }
    }
  }

  for (const stmt of sf.statements) {
    if (ts.isExpressionStatement(stmt)) {
      if (ts.isBinaryExpression(stmt.expression) && stmt.expression.operatorToken.kind === ts.SyntaxKind.CommaToken) {
        let cur = stmt.expression
        while (ts.isBinaryExpression(cur) && cur.operatorToken.kind === ts.SyntaxKind.CommaToken) {
          checkExpr(cur.right)
          cur = cur.left
        }
        checkExpr(cur)
      } else {
        checkExpr(stmt.expression)
      }
    }
  }

  return maps
}

/**
 * 校验单页有效 HTML（排除注释、template 子树、非可执行脚本类型与 JS 注释）中的：
 * - 唯一主启动模块入口与位于它前面的指定元数据模块；
 * - 无重复 modulepreload 且包含页面专属 .lean.js；
 * - 元数据中的唯一可执行 window.__VP_HASH_MAP__ 赋值且哈希匹配。
 */
export function inspectHtmlBootstrapAndPreloads(
  html,
  { base = '/intermediate-economist-hr/', expectedAppEntryFile, expectedLeanFile, expectedMdKey, expectedHash, metadata }
) {
  const tokens = tokenizeActiveHtml(html)
  const moduleScriptFiles = []
  const modulePreloadFiles = []
  const inlineHashMaps = []
  const assetsPrefix = `${base}assets/`

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (tok.type === 'open' && tok.tag === 'script') {
      const typeAttr = (tok.attrs.get('type') ?? '').trim().toLowerCase()
      const src = tok.attrs.get('src') ?? ''
      if (typeAttr === 'module' && src) {
        if (src.startsWith(assetsPrefix) && src.endsWith('.js')) {
          moduleScriptFiles.push(src.slice(assetsPrefix.length))
        } else {
          moduleScriptFiles.push(`INVALID:${src}`)
        }
      } else if (!src && EXECUTABLE_SCRIPT_TYPES.has(typeAttr) && tokens[i + 1]?.type === 'rawtext') {
        const extracted = extractExecutableHashMaps(tokens[i + 1].text)
        inlineHashMaps.push(...extracted)
      }
    } else if (tok.type === 'open' && tok.tag === 'link') {
      const relTokens = (tok.attrs.get('rel') ?? '').toLowerCase().split(/\s+/)
      const href = tok.attrs.get('href') ?? ''
      if (relTokens.includes('modulepreload') && href.startsWith(assetsPrefix) && href.endsWith('.js')) {
        modulePreloadFiles.push(href.slice(assetsPrefix.length))
      }
    }
  }

  const expectedScripts = metadata ? [metadata.file, expectedAppEntryFile] : [expectedAppEntryFile]
  const hasValidAppBootstrap = Boolean(
    expectedAppEntryFile &&
      moduleScriptFiles.length === expectedScripts.length &&
      expectedScripts.every((file, i) => moduleScriptFiles[i] === file)
  )
  const leanOccurrences = expectedLeanFile ? modulePreloadFiles.filter((f) => f === expectedLeanFile).length : 0
  const hasUniquePreloads = new Set(modulePreloadFiles).size === modulePreloadFiles.length
  const hasExpectedPagePreload = Boolean(expectedLeanFile && leanOccurrences === 1 && hasUniquePreloads)
  const maps = metadata ? metadata.maps : inlineHashMaps
  const hasMatchingHash = Boolean(
    maps.length === 1 &&
      (!metadata || inlineHashMaps.length === 0) &&
      expectedMdKey &&
      expectedHash &&
      maps[0][expectedMdKey.toLowerCase()] === expectedHash
  )

  return {
    moduleScriptFiles: moduleScriptFiles.filter((f) => !f.startsWith('INVALID:')),
    modulePreloadFiles,
    hasValidAppBootstrap,
    hasExpectedPagePreload,
    hasMatchingHash
  }
}
