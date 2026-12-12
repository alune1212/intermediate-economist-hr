import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { defineAsyncComponent, nextTick } from 'vue'
import './tokens.css'
import './custom.css'
import Layout from './Layout.vue'
import SectionFinish from './components/SectionFinish.vue'
import RecallCard from './components/RecallCard.vue'
import ChapterProgress from './components/ChapterProgress.vue'
import SyllabusBox from './components/SyllabusBox.vue'
import Quiz from './components/Quiz.vue'
import SubjectNavLink from './components/SubjectNavLink.vue'
import GuidedBlock from './components/GuidedBlock.vue'
import QuickCheck from './components/QuickCheck.vue'
import SourceBadge from './components/SourceBadge.vue'
import {
  consumePopstateNavigation,
  markPopstateNavigation,
  sanitizeHrefHash,
  sanitizeLocationHash,
  scheduleHashAlignment,
  shouldIgnoreHashChange,
  suppressHashAlignmentOnce,
  syncLocalNavVisibility,
  syncRouteSearch
} from './navigation'

// 在模块顶层（早于 VitePress createApp -> newRouter 注册 window 捕获监听）拦截同页点击：
// 1) 为同页锚点跳转提前保存当前 scrollPosition，确保浏览器后退精确恢复；
// 2) 在 VitePress router 解码前拦截含畸形百分号哈希（如 #part-%E0）的链接，杜绝同页 URIError。
if (typeof window !== 'undefined') {
  window.addEventListener(
    'click',
    (e) => {
      if (
        e.defaultPrevented ||
        !(e.target instanceof Element) ||
        e.target.closest('button') ||
        e.button !== 0 ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.metaKey
      ) {
        return
      }
      const link = e.target.closest('a')
      if (!link || link.closest('.vp-raw') || link.hasAttribute('download') || link.hasAttribute('target')) return
      const rawHref = link.getAttribute('href')
      if (!rawHref) return

      let parsed: URL
      try {
        parsed = new URL(rawHref, link.baseURI)
      } catch {
        return
      }
      if (parsed.origin !== window.location.origin) return

      const isSamePageAndQuery =
        parsed.pathname === window.location.pathname && parsed.search === window.location.search
      if (!isSamePageAndQuery) return

      // VitePress router 在恢复历史滚动时以 `!scrollPosition` 判空；将 0 存为 Number.EPSILON 可区分「显式 0px」与「无保存坐标」
      const storedScrollY = window.scrollY === 0 ? Number.EPSILON : window.scrollY
      const currentRel = `${window.location.pathname}${window.location.search}${window.location.hash}`

      const cleanHref = sanitizeHrefHash(parsed.href)
      if (cleanHref !== null) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (cleanHref !== currentRel) {
          window.history.replaceState({ ...(window.history.state ?? {}), scrollPosition: storedScrollY }, '')
          window.history.pushState({}, '', cleanHref)
        }
        syncRouteSearch()
        return
      }

      if (parsed.hash !== window.location.hash) {
        window.history.replaceState({ ...(window.history.state ?? {}), scrollPosition: storedScrollY }, '')
      }
      if (
        link.classList.contains('header-anchor') &&
        parsed.hash &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        suppressHashAlignmentOnce()
      }
    },
    { capture: true }
  )
}

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app, router }) {
    app.component('SectionFinish', SectionFinish)
    app.component('RecallCard', RecallCard)
    app.component('SubjectLab', defineAsyncComponent(() => import('./components/SubjectLab.vue')))
    app.component('ChapterProgress', ChapterProgress)
    app.component('SyllabusBox', SyllabusBox)
    app.component('Quiz', Quiz)
    app.component('SubjectNavLink', SubjectNavLink)
    app.component('GuidedBlock', GuidedBlock)
    app.component('QuickCheck', QuickCheck)
    app.component('SourceBadge', SourceBadge)
    app.component('EconSupplyDemandLab', defineAsyncComponent(() => import('./components/EconSupplyDemandLab.vue')))

    if (typeof window !== 'undefined') {
      // 在减少动效偏好下，将 VitePress 内置「回到顶部」与标题锚点的显式 smooth 滚动统一降级为瞬时跳转
      const origScrollTo = window.scrollTo.bind(window)
      window.scrollTo = ((...args: [ScrollToOptions?] | [number, number]) => {
        if (
          args.length === 1 &&
          args[0] &&
          typeof args[0] === 'object' &&
          args[0].behavior === 'smooth' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          origScrollTo({ ...args[0], behavior: 'instant' as ScrollBehavior })
          return
        }
        ;(origScrollTo as (...a: unknown[]) => void)(...args)
      }) as typeof window.scrollTo

      sanitizeLocationHash()
      syncRouteSearch()
      syncLocalNavVisibility()
      if (window.location.hash) {
        scheduleHashAlignment(window.location.hash)
      }

      window.addEventListener(
        'popstate',
        () => {
          markPopstateNavigation()
          sanitizeLocationHash()
          syncRouteSearch()
        },
        { capture: true }
      )

      window.addEventListener('hashchange', () => {
        if (shouldIgnoreHashChange()) return
        if (sanitizeLocationHash() && window.location.hash) {
          scheduleHashAlignment(window.location.hash)
        }
      })

      const prevBefore = router.onBeforeRouteChange
      router.onBeforeRouteChange = async (to: string) => {
        const cleanHref = sanitizeHrefHash(to)
        if (cleanHref !== null) {
          await router.go(cleanHref)
          return false
        }
        if (prevBefore) return await prevBefore(to)
      }

      const prevAfterLoad = router.onAfterPageLoad
      router.onAfterPageLoad = async (to: string) => {
        if (prevAfterLoad) await prevAfterLoad(to)
        syncLocalNavVisibility()
      }

      const prevAfter = router.onAfterRouteChange
      router.onAfterRouteChange = async (to: string) => {
        sanitizeLocationHash()
        syncRouteSearch()
        syncLocalNavVisibility()
        const wasPopstate = consumePopstateNavigation()
        if (
          wasPopstate &&
          typeof window.history.state?.scrollPosition === 'number' &&
          window.history.state.scrollPosition === 0
        ) {
          nextTick(() => {
            window.requestAnimationFrame(() => window.scrollTo(0, 0))
          })
        } else if (!wasPopstate && window.location.hash) {
          scheduleHashAlignment(window.location.hash)
        }
        if (prevAfter) await prevAfter(to)
      }
    }
  }
} satisfies Theme
