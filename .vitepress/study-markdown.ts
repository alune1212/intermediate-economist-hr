import type { MarkdownRenderer } from 'vitepress'
import { chapters } from './data/chapters.ts'
import { recallPrompts } from './data/recall.ts'

type MarkdownState = Parameters<Parameters<MarkdownRenderer['core']['ruler']['push']>[1]>[0]
type MarkdownToken = MarkdownState['tokens'][number]

function headingText(token: MarkdownToken | undefined): string {
  if (token?.type !== 'inline') return ''
  return (token.children ?? [])
    .filter((child) => child.type === 'text' || child.type === 'code_inline')
    .map((child) => child.content)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

function registerHeadingAnchors(md: MarkdownRenderer) {
  // 优先保障顶层标题锚点唯一性：仅剥离占用已声明标题锚点的冲突嵌套标题或非标题显式 ID（如引用/列表内的 {#速记卡}），完整保留无冲突的 {#reference}。
  const rawAnchorRule = (
    md.core.ruler as unknown as {
      __rules__: Array<{ name: string; fn: (state: MarkdownState) => void }>
    }
  ).__rules__.find((r) => r.name === 'anchor')?.fn

  if (rawAnchorRule) {
    md.core.ruler.at('anchor', (state) => {
      for (const tok of state.tokens) {
        if (tok.type === 'heading_open' && tok.level > 0) {
          tok.type = 'ehr_nested_heading_pending'
        }
      }
      rawAnchorRule(state)

      const topIds = new Set<string>()
      for (const tok of state.tokens) {
        if (tok.type === 'heading_open' && tok.level === 0) {
          const id = tok.attrGet('id')
          if (id) topIds.add(id)
          tok.type = 'ehr_top_heading_done'
        }
      }

      const nestedItems: Array<{
        openTok: (typeof state.tokens)[number]
        inlineTok: (typeof state.tokens)[number] | undefined
        origChildren: NonNullable<(typeof state.tokens)[number]['children']>
      }> = []

      for (let i = 0; i < state.tokens.length; i++) {
        const tok = state.tokens[i]
        if (tok.type === 'ehr_nested_heading_pending') {
          const inlineTok = state.tokens[i + 1]
          nestedItems.push({
            openTok: tok,
            inlineTok,
            origChildren: [...(inlineTok?.children ?? [])]
          })
        }
      }

      // 预先保留源码无冲突显式 {#id}，避免自动后缀（如 reference-1）抢占后续作者显式声明的唯一锚点
      const reservedExplicitIds = new Set<string>()
      for (const tok of state.tokens) {
        if (tok.type === 'ehr_top_heading_done') continue
        const explicit = tok.attrGet('id')
        if (explicit && !topIds.has(explicit)) {
          reservedExplicitIds.add(explicit)
        }
      }

      const claimedIds = new Set<string>(topIds)
      const nestedCounts = new Map<string, number>()

      for (const item of nestedItems) {
        item.openTok.type = 'heading_open'
        rawAnchorRule(state)
        const assignedId = item.openTok.attrGet('id')
        if (assignedId && topIds.has(assignedId)) {
          item.openTok.attrs = (item.openTok.attrs ?? []).filter(([k]) => k !== 'id' && k !== 'tabindex')
          if (item.inlineTok) {
            item.inlineTok.children = item.origChildren
          }
        } else if (assignedId) {
          let finalId = assignedId
          if (claimedIds.has(finalId)) {
            let n = nestedCounts.get(assignedId) ?? 1
            while (claimedIds.has(`${assignedId}-${n}`) || reservedExplicitIds.has(`${assignedId}-${n}`)) {
              n++
            }
            nestedCounts.set(assignedId, n + 1)
            finalId = `${assignedId}-${n}`
            item.openTok.attrSet('id', finalId)
            const children = item.inlineTok?.children ?? []
            for (let ci = item.origChildren.length; ci < children.length; ci++) {
              const child = children[ci]
              if (
                child.type === 'link_open' &&
                (child.attrGet('class') ?? '').split(/\s+/).includes('header-anchor')
              ) {
                const prevHref = child.attrGet('href')
                if (prevHref === `#${encodeURIComponent(assignedId)}`) {
                  child.attrSet('href', `#${encodeURIComponent(finalId)}`)
                } else if (prevHref === `#${assignedId}`) {
                  child.attrSet('href', `#${finalId}`)
                }
              }
            }
          }
          claimedIds.add(finalId)
        }
        item.openTok.type = 'ehr_nested_heading_done'
      }

      for (const tok of state.tokens) {
        if (tok.type === 'ehr_top_heading_done' || tok.type === 'ehr_nested_heading_done') {
          tok.type = 'heading_open'
        }
      }

      for (const tok of state.tokens) {
        if (tok.type === 'heading_open') continue
        const id = tok.attrGet('id')
        if (!id) continue
        if (claimedIds.has(id)) {
          tok.attrs = (tok.attrs ?? []).filter(([k]) => k !== 'id')
        } else {
          claimedIds.add(id)
        }
      }
    })
  }
}

function lessonChapter(state: MarkdownState) {
  const id = state.env?.frontmatter?.id ?? state.src.match(/<ChapterProgress\s+id="((?:hr|econ)-\d\d)"/)?.[1]
  return chapters.find(c => c.id === id)
}

function registerFlashcardChecklist(md: MarkdownRenderer) {
  // 将每章顶层 `## 速记卡` 下顶层无序列表项首段的未转义 `- [ ] ` / `- [x] ` 编译为原生可勾选复选条，保留后续加粗与代码令牌。
  md.core.ruler.push('ehr_flashcard_checklist', (state) => {
    const chapter = lessonChapter(state)
    let number = 0
    let inFlashcardSection = false
    let topBulletOpenIdx = -1
    let topBulletHasChecklist = false
    let currentItem: {
      itemOpenIdx: number
      seenFirstBlock: boolean
      inFirstParagraph: boolean
      transformed: boolean
    } | null = null

    for (let i = 0; i < state.tokens.length; i++) {
      const tok = state.tokens[i]

      if (tok.type === 'heading_open' && tok.level === 0 && (tok.tag === 'h1' || tok.tag === 'h2')) {
        inFlashcardSection = tok.tag === 'h2' && headingText(state.tokens[i + 1]) === '速记卡'
        continue
      }

      if (!inFlashcardSection) continue

      if (tok.type === 'bullet_list_open' && tok.level === 0) {
        topBulletOpenIdx = i
        topBulletHasChecklist = false
        continue
      }

      if (tok.type === 'bullet_list_close' && tok.level === 0) {
        if (topBulletOpenIdx >= 0 && topBulletHasChecklist) {
          state.tokens[topBulletOpenIdx].attrJoin('class', 'ehr-flashcard-list')
        }
        topBulletOpenIdx = -1
        topBulletHasChecklist = false
        continue
      }

      if (topBulletOpenIdx < 0) continue

      if (tok.type === 'list_item_open' && tok.level === 1) {
        currentItem = {
          itemOpenIdx: i,
          seenFirstBlock: false,
          inFirstParagraph: false,
          transformed: false
        }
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

      if (tok.type === 'inline' && tok.level === 3 && currentItem.inFirstParagraph && !currentItem.transformed) {
        // 校验原始行内源码以排除反斜杠转义（如 `\[ ] `）
        if (!/^\[([ xX])\]\s+/.test(tok.content)) continue
        const children = tok.children
        if (!children || children.length === 0) continue
        const first = children[0]
        if (first.type !== 'text') continue
        const m = first.content.match(/^\[([ xX])\]\s+/)
        if (!m) continue

        const isChecked = m[1].toLowerCase() === 'x'
        first.content = first.content.slice(m[0].length)
        if (first.content.length === 0) {
          children.shift()
        }
        tok.content = tok.content.replace(/^\[[ xX]\]\s+/, '')

        const openHtml = new state.Token('html_inline', '', 0)
        openHtml.content = `<label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check"${isChecked ? ' checked' : ''} /><span class="ehr-flashcard-text">`

        const closeHtml = new state.Token('html_inline', '', 0)
        closeHtml.content = '</span></label>'

        if (chapter) {
          number++
          const prompt = recallPrompts[chapter.id]?.[number - 1]
          if (!prompt) throw new Error(`${chapter.id} 缺少第 ${number} 张速记卡的问题`)
          openHtml.content = `<RecallCard id="${chapter.id}" :number="${number}" prompt="${md.utils.escapeHtml(prompt)}">` + openHtml.content
          closeHtml.content += '</RecallCard>'
        }

        children.unshift(openHtml)
        children.push(closeHtml)

        currentItem.transformed = true
        state.tokens[currentItem.itemOpenIdx].attrJoin('class', 'ehr-flashcard-li')
        topBulletHasChecklist = true
      }
    }
  })
}

function registerTableWrap(md: MarkdownRenderer) {
  // 完成 Markdown 属性解析后再包装数据表。
  md.core.ruler.push('ehr_table_wrap', (state) => {
    const out: typeof state.tokens = []
    let lastHeading = ''
    let inThead = false
    const comparisonPage = state.src.includes('<ComparisonGuide />')
    let comparisonId = ''
    let row = 0
    const labelCounts = new Map<string, number>()

    for (let i = 0; i < state.tokens.length; i++) {
      const tok = state.tokens[i]

      if (tok.type === 'heading_open' && tok.level === 0) {
        const text = headingText(state.tokens[i + 1])
        if (text) lastHeading = text
        if (comparisonPage) comparisonId = text.match(/^表\s*(\d+)：/)?.[1] ?? ''
      }

      if (tok.type === 'thead_open') inThead = true
      else if (tok.type === 'thead_close') inThead = false
      else if (inThead && tok.type === 'th_open' && tok.attrGet('scope') === null) {
        tok.attrSet('scope', 'col')
      }

      if (comparisonId && !inThead && tok.type === 'tr_open') {
        tok.attrSet('id', `compare-${comparisonId}-row-${++row}`)
      }
      if (tok.type === 'table_open') {
        row = 0
        const baseLabel = lastHeading ? `${lastHeading}数据表` : '数据对照表'
        const seen = (labelCounts.get(baseLabel) ?? 0) + 1
        labelCounts.set(baseLabel, seen)
        const ariaLabel = seen > 1 ? `${baseLabel}（${seen}）` : baseLabel

        const wrapOpen = new state.Token('ehr_table_wrap_open', 'div', 1)
        wrapOpen.attrSet('class', 'ehr-table-wrap')
        wrapOpen.attrSet('role', 'region')
        wrapOpen.attrSet('aria-label', ariaLabel)
        out.push(wrapOpen)
        out.push(tok)
        const captionOpen = new state.Token('ehr_table_caption_open', 'caption', 1)
        captionOpen.attrSet('class', 'ehr-sr-only')
        const captionText = new state.Token('text', '', 0)
        captionText.content = ariaLabel
        const captionClose = new state.Token('ehr_table_caption_close', 'caption', -1)
        out.push(captionOpen, captionText, captionClose)
        continue
      }

      if (tok.type === 'table_close') {
        comparisonId = ''
        out.push(tok)
        const wrapClose = new state.Token('ehr_table_wrap_close', 'div', -1)
        out.push(wrapClose)
        continue
      }

      out.push(tok)
    }

    state.tokens = out
  })
}

// 新锚点独立于教材标题。旧的中文链接、目录和全文检索仍指向原来的标题。
function registerLessonSections(md: MarkdownRenderer) {
  md.core.ruler.push('ehr_lesson_sections', (state) => {
    const chapter = lessonChapter(state)
    if (!chapter) return
    const out: MarkdownToken[] = []
    let block = ''
    let section = 0
    const insert = (html: string) => {
      const token = new state.Token('html_block', '', 0)
      token.content = html + '\n'
      out.push(token)
    }
    const finish = () => {
      if (section) insert(`<SectionFinish id="${chapter.id}" :section="${section}" />`)
    }
    for (let i = 0; i < state.tokens.length; i++) {
      const tok = state.tokens[i]
      if (tok.type !== 'heading_open' || tok.level !== 0 || !['h2', 'h3'].includes(tok.tag)) {
        out.push(tok)
        continue
      }
      const title = headingText(state.tokens[i + 1])
      const isSection = tok.tag === 'h3' && block === '正文精讲' && /^第[一二三四五六七八九十\d]+节/.test(title)
      if (tok.tag === 'h2') {
        if (block === '核心脉络') insert('</details>')
        if (block === '正文精讲') finish()
        block = title
      } else if (isSection) {
        finish()
        section++
        insert(`<span id="section-${section}" class="ehr-section-anchor" tabindex="-1"></span>`)
      }
      out.push(tok, state.tokens[++i], state.tokens[++i])
      if (tok.tag === 'h2' && block === '核心脉络') {
        const links = chapter.sections.map((s, n) =>
          `<a href="#section-${n + 1}">${n + 1}. ${md.utils.escapeHtml(s)}</a>`)
        insert(`<nav class="ehr-section-links" aria-label="按节阅读">${links.join('')}</nav>`)
        insert('<details class="ehr-outline"><summary>展开本章知识提纲</summary>')
      }
      if (isSection && section === 1 && ['hr-07', 'hr-05', 'econ-02', 'econ-24'].includes(chapter.id)) {
        insert(`<SubjectLab id="${chapter.id}" />`)
      }
    }
    state.tokens = out
  })
}

export function configureStudyMarkdown(md: MarkdownRenderer) {
  registerHeadingAnchors(md)
  registerFlashcardChecklist(md)
  registerTableWrap(md)
  registerLessonSections(md)
}
