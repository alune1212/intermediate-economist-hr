import { defineConfig, type DefaultTheme } from 'vitepress'
import { chapters, parts, subjects, chapterLink, type Subject } from './data/chapters'
import { localSearchAssets } from './local-search-assets'

function subjectSidebar(subject: Subject): DefaultTheme.SidebarItem[] {
  const s = subjects[subject]
  return [
    { text: `${s.short}总览`, link: `/${s.dir}/` },
    ...parts
      .filter((p) => p.subject === subject)
      .map((p) => ({
        text: p.name,
        collapsed: false,
        items: chapters
          .filter((c) => c.part === p.key)
          .map((c) => ({ text: `第 ${c.no} 章 ${c.title}`, link: chapterLink(c) }))
      }))
  ]
}

const toolsSidebar: DefaultTheme.SidebarItem[] = [
  {
    text: '速查',
    items: [
      { text: '速查总览', link: '/04-cheat-sheets/' },
      { text: '公式速查', link: '/04-cheat-sheets/formulas' },
      { text: '易混对比表', link: '/04-cheat-sheets/comparison-tables' },
      { text: '法条数字速记', link: '/04-cheat-sheets/legal-numbers' },
      { text: '教材版本变更记录', link: '/04-cheat-sheets/edition-changes' }
    ]
  },
  {
    text: '练习',
    items: [
      { text: '练习总览', link: '/03-practice/' },
      { text: '错题本', link: '/03-practice/mistakes/' },
      { text: '模考记录', link: '/03-practice/mock-exams/' }
    ]
  },
  {
    text: '备考指南',
    items: [
      { text: '考试指南', link: '/docs/exam-guide' },
      { text: '学习计划', link: '/docs/study-plan' },
      { text: '学习方法', link: '/docs/methodology' },
      { text: '周复盘日志', link: '/05-logs/' }
    ]
  }
]

// 中文搜索：单字 + 相邻二字组合，英文/数字按词
function cjkTokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9.%]+|[\u4e00-\u9fa5]/g) ?? []
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    out.push(w)
    const next = words[i + 1]
    if (next && /[\u4e00-\u9fa5]/.test(w) && /[\u4e00-\u9fa5]/.test(next)) out.push(w + next)
  }
  return out
}

export default defineConfig({
  lang: 'zh-CN',
  title: '中级经济师·人力资源',
  description: '中级经济师（人力资源管理）系统学习站：2026 版教材 56 章讲义、自测题、进度追踪',
  base: '/intermediate-economist-hr/',
  cleanUrls: true,
  lastUpdated: true,
  scrollOffset: {
    selector: ['.VPLocalNav[data-ehr-visible]', '.VPNavBar'],
    padding: 24
  },
  srcExclude: [
    'AGENTS.md',
    'README.md',
    'templates/**',
    'node_modules/**',
    'openspec/**',
    'design-demos/**',
    'refs/**',
    'design-spec.md',
    'direction-approved.md',
    'directions.md',
    'polish-log.md'
  ],
  head: [
    ['meta', { name: 'color-scheme', content: 'light dark' }],
    ['meta', { name: 'theme-color', content: '#1E4EC7', 'data-ehr-theme-color': 'true' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap'
      }
    ]
  ],
  markdown: {
    lineNumbers: false,
    config(md) {
      // 由滚动外层管理焦点，内表沿用 Markdown 的原生属性渲染。
      md.renderer.rules.table_open = (tokens, idx, options, _env, renderer) =>
        renderer.renderToken(tokens, idx, options)

      // 优先保障顶层标题锚点唯一性：仅剥离占用已声明标题锚点的冲突嵌套标题或非标题显式 ID（如引用/列表内的 {#速记卡}），完整保留无冲突的 {#reference}。
      const rawAnchorRule = (
        md.core.ruler as unknown as {
          __rules__: Array<{ name: string; fn: (s: Parameters<Parameters<typeof md.core.ruler.push>[1]>[0]) => void }>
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

      // 将每章顶层 `## 速记卡` 下顶层无序列表项首段的未转义 `- [ ] ` / `- [x] ` 编译为原生可勾选复选条，保留后续加粗与代码令牌。
      md.core.ruler.push('ehr_flashcard_checklist', (state) => {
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
            const next = state.tokens[i + 1]
            const headingText =
              next && next.type === 'inline'
                ? (next.children ?? [])
                    .filter((c) => c.type === 'text' || c.type === 'code_inline')
                    .map((c) => c.content)
                    .join('')
                    .replace(/\s+/g, ' ')
                    .trim()
                : ''
            inFlashcardSection = tok.tag === 'h2' && headingText === '速记卡'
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

            children.unshift(openHtml)
            children.push(closeHtml)

            currentItem.transformed = true
            state.tokens[currentItem.itemOpenIdx].attrJoin('class', 'ehr-flashcard-li')
            topBulletHasChecklist = true
          }
        }
      })

      // 完成 Markdown 属性解析后再包装数据表。
      md.core.ruler.push('ehr_table_wrap', (state) => {
        const out: typeof state.tokens = []
        let lastHeading = ''
        let inThead = false
        const labelCounts = new Map<string, number>()

        for (let i = 0; i < state.tokens.length; i++) {
          const tok = state.tokens[i]

          if (tok.type === 'heading_open' && tok.level === 0) {
            const next = state.tokens[i + 1]
            if (next && next.type === 'inline') {
              const text = (next.children ?? [])
                .filter((c) => c.type === 'text' || c.type === 'code_inline')
                .map((c) => c.content)
                .join('')
                .replace(/\s+/g, ' ')
                .trim()
              if (text) lastHeading = text
            }
          }

          if (tok.type === 'thead_open') inThead = true
          else if (tok.type === 'thead_close') inThead = false
          else if (inThead && tok.type === 'th_open' && tok.attrGet('scope') === null) {
            tok.attrSet('scope', 'col')
          }

          if (tok.type === 'table_open') {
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
            continue
          }

          if (tok.type === 'table_close') {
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
  },
  vite: {
    plugins: [localSearchAssets()],
    build: {
      assetsInlineLimit: (file) => /\/data\/quizzes\/[^/]+\.json$/.test(file) ? false : undefined
    }
  },
  themeConfig: {
    siteTitle: '中级经济师 人力资源',
    nav: [
      { text: '今日学习', link: '/' },
      { component: 'SubjectNavLink', props: { subject: 'hr' } },
      { component: 'SubjectNavLink', props: { subject: 'econ' } },
      { text: '速查', link: '/04-cheat-sheets/', activeMatch: '^/04-cheat-sheets/' },
      { text: '错题本', link: '/03-practice/mistakes/', activeMatch: '^/03-practice/' },
      { text: '学习计划', link: '/docs/study-plan', activeMatch: '^/docs/' }
    ],
    sidebar: {
      '/01-economics-basics/': subjectSidebar('econ'),
      '/02-hr-management/': subjectSidebar('hr'),
      '/04-cheat-sheets/': toolsSidebar,
      '/03-practice/': toolsSidebar,
      '/docs/': toolsSidebar,
      '/05-logs/': toolsSidebar
    },
    outline: { level: [2, 3], label: '本页目录' },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索', buttonAriaLabel: '搜索' },
          modal: {
            noResultsText: '没有找到结果',
            resetButtonTitle: '清除',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
          }
        },
        miniSearch: {
          options: { tokenize: cjkTokenize, processTerm: (t: string) => t },
          // 客户端函数会被序列化，必须自包含，不能引用外部变量
          searchOptions: {
            combineWith: 'AND',
            prefix: false,
            fuzzy: false,
            processTerm: (t: string) => t,
            tokenize: (text: string) => {
              const words = text.toLowerCase().match(/[a-z0-9.%]+|[\u4e00-\u9fa5]/g) || []
              const out: string[] = []
              for (let i = 0; i < words.length; i++) {
                out.push(words[i])
                const n = words[i + 1]
                if (n && /[\u4e00-\u9fa5]/.test(words[i]) && /[\u4e00-\u9fa5]/.test(n)) out.push(words[i] + n)
              }
              return out
            }
          }
        }
      }
    },
    docFooter: { prev: '上一页', next: '下一页' },
    lastUpdated: { text: '最后更新' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '深色模式',
    footer: {
      message: '讲义与自测题为原创整理，依据 2026 版官方教材与考试大纲；法条与数字请以正版教材为准。',
      copyright: 'MIT License'
    }
  }
})
