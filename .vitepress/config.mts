import { defineConfig, type DefaultTheme } from 'vitepress'
import { EDITION, chapters, orderedParts, subjects, chapterLink, subjectLink, type Subject } from './data/chapters.ts'
import { localSearchAssets } from './local-search-assets.ts'
import { configureStudyMarkdown } from './study-markdown.ts'

function subjectSidebar(subject: Subject): DefaultTheme.SidebarItem[] {
  const s = subjects[subject]
  return [
    { text: `${s.short}总览`, link: subjectLink(subject) },
    ...orderedParts(subject, 'book').map((p) => ({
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

// 索引与查询共用自包含的分词函数，VitePress 会将它序列化到浏览器。
function cjkTokenize(text: string): string[] {
  const out: string[] = []
  for (const word of text.toLowerCase().match(/[a-z0-9]+(?:\.[a-z0-9]+)*%?|\p{Script=Han}+/gu) ?? []) {
    if (/^[a-z0-9]/.test(word)) {
      out.push(word)
      continue
    }
    const chars = Array.from(word)
    for (let i = 0; i < chars.length; i++) {
      out.push(chars[i])
      if (i + 1 < chars.length) out.push(chars[i] + chars[i + 1])
    }
  }
  return out
}

const lightThemeColor = '#1E4EC7'

export default defineConfig({
  lang: 'zh-CN',
  title: '中级经济师·人力资源',
  description: `中级经济师（人力资源管理）系统学习站：${EDITION} 版教材 ${chapters.length} 章讲义、自测题、进度追踪`,
  base: '/intermediate-economist-hr/',
  cleanUrls: true,
  lastUpdated: true,
  srcExclude: [
    'AGENTS.md',
    'README.md',
    'templates/**',
    'node_modules/**',
    'openspec/**',
    'docs/architecture/**',
    'design-demos/**',
    'refs/**',
    'design-spec.md',
    'direction-approved.md',
    'directions.md',
    'polish-log.md'
  ],
  head: [
    ['link', { rel: 'icon', href: '/intermediate-economist-hr/images/book.svg', type: 'image/svg+xml' }],
    ['meta', { name: 'color-scheme', content: 'light dark' }],
    ['meta', { name: 'text-scale', content: 'scale' }],
    ['meta', {
      name: 'theme-color',
      content: lightThemeColor,
      'data-ehr-theme-light': lightThemeColor,
      'data-ehr-theme-dark': '#0E1522'
    }],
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
    tasklist: false,
    lineNumbers: false,
    tableTabIndex: false,
    config: configureStudyMarkdown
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
      { text: '错题本', link: '/03-practice/mistakes/' },
      { text: '学习计划', link: '/docs/study-plan' }
    ],
    sidebar: {
      [subjectLink('econ')]: subjectSidebar('econ'),
      [subjectLink('hr')]: subjectSidebar('hr'),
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
          searchOptions: {
            combineWith: 'AND',
            prefix: false,
            fuzzy: false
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
