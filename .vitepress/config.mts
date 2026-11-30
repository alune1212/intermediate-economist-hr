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
  srcExclude: ['README.md', 'templates/**', 'node_modules/**', 'openspec/**'],
  head: [['meta', { name: 'theme-color', content: '#0f766e' }]],
  markdown: { lineNumbers: false },
  vite: { plugins: [localSearchAssets()] },
  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '经济基础', link: '/01-economics-basics/', activeMatch: '^/01-economics-basics/' },
      { text: '人力实务', link: '/02-hr-management/', activeMatch: '^/02-hr-management/' },
      { text: '速查', link: '/04-cheat-sheets/', activeMatch: '^/04-cheat-sheets/' },
      { text: '错题本', link: '/03-practice/mistakes/' },
      { text: '学习计划', link: '/docs/study-plan' }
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
    socialLinks: [{ icon: 'github', link: 'https://github.com/alune1212/intermediate-economist-hr' }],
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
