// 客户端路由查询参数同步、畸形哈希防护、局部目录可见性标记与跨布局锚点稳定对齐
import { nextTick, ref } from 'vue'

export type CatalogFilter = 'all' | 'star5' | 'changed' | 'todo'

const VALID_FILTERS = new Set<CatalogFilter>(['star5', 'changed', 'todo'])
const HASH_OFFSET_PADDING = 24

export const routeSearch = ref('')

let isPopstateNav = false
let suppressNextHashChange = false
let suppressHashTimer = 0
let cancelHashStabilizer: (() => void) | null = null

export function markPopstateNavigation() {
  isPopstateNav = true
  suppressHashAlignmentOnce()
}

/** 在同页默认平滑锚点滚动或历史回退前抑制紧随其后的单次 hashchange 瞬时校正 */
export function suppressHashAlignmentOnce() {
  suppressNextHashChange = true
  if (typeof window !== 'undefined') {
    if (suppressHashTimer) window.clearTimeout(suppressHashTimer)
    suppressHashTimer = window.setTimeout(() => {
      suppressNextHashChange = false
      suppressHashTimer = 0
    }, 0)
  }
  cancelHashStabilizer?.()
  cancelHashStabilizer = null
}

export function shouldIgnoreHashChange(): boolean {
  if (!suppressNextHashChange) return false
  suppressNextHashChange = false
  if (typeof window !== 'undefined' && suppressHashTimer) {
    window.clearTimeout(suppressHashTimer)
    suppressHashTimer = 0
  }
  return true
}

export function consumePopstateNavigation(): boolean {
  const v = isPopstateNav
  isPopstateNav = false
  return v
}

export function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

/** 若地址栏存在非法百分号编码哈希（如 #part-%E0），在路由与大纲解码前无损剥离无效片段 */
export function sanitizeLocationHash(): boolean {
  if (typeof window === 'undefined') return true
  const rawHash = window.location.hash
  if (!rawHash) return true
  if (safeDecodeURIComponent(rawHash.slice(1)) !== null) return true
  const clean = `${window.location.pathname}${window.location.search}`
  window.history.replaceState(window.history.state ?? {}, '', clean)
  return false
}

/** 清理即将跳转 URL 中的非法哈希片段，返回清理后的安全地址（无变化时返回 null） */
export function sanitizeHrefHash(href: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    const url = new URL(href, window.location.origin)
    if (!url.hash) return null
    if (safeDecodeURIComponent(url.hash.slice(1)) !== null) return null
    return `${url.pathname}${url.search}`
  } catch {
    return null
  }
}

export function syncRouteSearch() {
  if (typeof window === 'undefined') return
  routeSearch.value = window.location.search
}

/** 同步标记当前实际可见的局部目录栏，确保 VitePress getScrollOffset() 在初次冷加载与换页前即可命中 */
export function syncLocalNavVisibility() {
  if (typeof document === 'undefined') return
  const localNav = document.querySelector<HTMLElement>('.Layout > .VPLocalNav')
  if (!localNav) return
  if (localNav.getBoundingClientRect().height > 0) {
    localNav.setAttribute('data-ehr-visible', 'true')
  } else {
    localNav.removeAttribute('data-ehr-visible')
  }
}

function getVisibleStickyBottom(): number {
  if (typeof document === 'undefined') return 0
  syncLocalNavVisibility()
  const localNav = document.querySelector<HTMLElement>('.Layout > .VPLocalNav[data-ehr-visible]')
  if (localNav) {
    const bot = localNav.getBoundingClientRect().bottom
    if (bot > 0) return bot
  }
  const navBar = document.querySelector<HTMLElement>('.VPNavBar')
  if (navBar) {
    const bot = navBar.getBoundingClientRect().bottom
    if (bot > 0) return bot
  }
  return 0
}

/** 将主内容区内的哈希目标精确对齐至可见吸顶栏下方 24px（自动扣除 .vp-doc h2 自身的顶部内边距） */
export function alignHashTargetOnce(rawHash = typeof window !== 'undefined' ? window.location.hash : ''): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !rawHash) return false
  const id = safeDecodeURIComponent(rawHash.replace(/^#/, ''))
  if (!id) return false
  const target = document.getElementById(id)
  if (!target || target.closest('.VPLocalSearchBox')) return false
  if (document.body.style.overflow === 'hidden') return false

  const navBottom = getVisibleStickyBottom()
  const paddingTop = parseFloat(window.getComputedStyle(target).paddingTop) || 0
  const desiredTextTop = navBottom + HASH_OFFSET_PADDING
  const currentTextTop = target.getBoundingClientRect().top + paddingTop
  const delta = currentTextTop - desiredTextTop
  if (Math.abs(delta) > 1) {
    window.scrollTo(0, Math.max(0, Math.round(window.scrollY + delta)))
  }
  return true
}

/**
 * 在冷直达、SPA 正向带哈希换页或同页哈希跳转后，跨侧栏显隐（useSidebar 二次 tick）与异步沙盘挂载期稳定对齐目标位置。
 * 一旦用户主动滚轮/触控/按键滚动、发生历史前进后退或超过观测窗口立即停止，绝不覆盖用户滚动或历史恢复位置。
 */
export function scheduleHashAlignment(expectedHash?: string) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  cancelHashStabilizer?.()
  cancelHashStabilizer = null

  if (!sanitizeLocationHash()) return
  const targetHash = expectedHash ?? window.location.hash
  if (!targetHash || safeDecodeURIComponent(targetHash.replace(/^#/, '')) === null) return

  let stopped = false
  let raf1 = 0
  let raf2 = 0
  let stopTimer = 0
  let ro: ResizeObserver | null = null

  const stop = () => {
    if (stopped) return
    stopped = true
    if (raf1) window.cancelAnimationFrame(raf1)
    if (raf2) window.cancelAnimationFrame(raf2)
    if (stopTimer) window.clearTimeout(stopTimer)
    ro?.disconnect()
    ro = null
    window.removeEventListener('pointerdown', stop)
    window.removeEventListener('wheel', stop)
    window.removeEventListener('touchmove', stop)
    window.removeEventListener('keydown', onKeyInterrupt)
    if (cancelHashStabilizer === stop) cancelHashStabilizer = null
  }

  const onKeyInterrupt = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Enter'].includes(e.key)) {
      stop()
    }
  }

  const runAlign = () => {
    if (stopped || window.location.hash !== targetHash) return
    alignHashTargetOnce(targetHash)
  }

  cancelHashStabilizer = stop
  window.addEventListener('pointerdown', stop, { passive: true })
  window.addEventListener('wheel', stop, { passive: true })
  window.addEventListener('touchmove', stop, { passive: true })
  window.addEventListener('keydown', onKeyInterrupt)

  nextTick(() => {
    if (stopped) return
    runAlign()
    raf1 = window.requestAnimationFrame(() => {
      if (stopped) return
      runAlign()
      raf2 = window.requestAnimationFrame(() => {
        if (stopped) return
        runAlign()
      })
    })

    if (typeof ResizeObserver !== 'undefined' && !stopped) {
      ro = new ResizeObserver(() => {
        runAlign()
      })
      const contentEl = document.querySelector('.VPContent')
      const docEl = document.querySelector('.VPContent .VPDoc')
      const bodyEl = document.body
      if (contentEl) ro.observe(contentEl)
      if (docEl) ro.observe(docEl)
      if (bodyEl) ro.observe(bodyEl)
    }
  })

  stopTimer = window.setTimeout(stop, 700)
}

export function parseCatalogFilter(search: string): CatalogFilter {
  const raw = new URLSearchParams(search).get('filter')
  if (raw && VALID_FILTERS.has(raw as CatalogFilter)) {
    return raw as CatalogFilter
  }
  return 'all'
}

export function pushCatalogFilter(next: CatalogFilter) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (next === 'all') {
    url.searchParams.delete('filter')
  } else {
    url.searchParams.set('filter', next)
  }
  const target = `${url.pathname}${url.search}${url.hash}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (target !== current) {
    const scrollPosition = window.scrollY
    window.history.replaceState({ ...window.history.state, scrollPosition }, '')
    window.history.pushState({ scrollPosition }, '', target)
  }
  routeSearch.value = url.search
}

export function buildCatalogHref(basePath: string, filter: CatalogFilter, hash = ''): string {
  const q = filter === 'all' ? '' : `?filter=${filter}`
  const h = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : ''
  return `${basePath}${q}${h}`
}
