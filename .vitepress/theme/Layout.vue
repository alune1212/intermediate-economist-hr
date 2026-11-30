<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import { onContentUpdated, useData, useRoute } from 'vitepress'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DEFAULT_EXAM_DATE } from '../data/plan'
import { loadState, state } from './store'
import { calcDaysLeft } from './study'
import { openExamDateDialog } from './dialog'
import { syncRouteSearch } from './navigation'
import ExamDateDialog from './components/ExamDateDialog.vue'

const { Layout } = DefaultTheme
const { isDark } = useData()
const route = useRoute()

const LIGHT_THEME_COLOR = '#1E4EC7'
const DARK_THEME_COLOR = '#0E1522'

const mounted = ref(false)
const examDate = computed(() => state.examDate || DEFAULT_EXAM_DATE)
const daysLeft = computed(() => (mounted.value ? calcDaysLeft(state.examDate) : null))
let tableResizeObserver: ResizeObserver | null = null
let motionPreference: MediaQueryList | undefined

function syncHeadingAnchors() {
  if (!motionPreference) return
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.vp-doc a.header-anchor')) {
    // 原生同页锚点遵循 CSS 滚动设置，绕过 VitePress 的显式平滑滚动。
    if (motionPreference.matches) link.target = '_self'
    else link.removeAttribute('target')
  }
}

onContentUpdated(syncHeadingAnchors)

function updateWrapFocusable(el: HTMLElement) {
  if (el.scrollWidth > el.clientWidth + 1) {
    el.setAttribute('tabindex', '0')
  } else {
    el.removeAttribute('tabindex')
  }
}

function observeDocTables() {
  if (typeof document === 'undefined') return
  tableResizeObserver?.disconnect()
  tableResizeObserver = null

  const wraps = Array.from(document.querySelectorAll<HTMLElement>('.vp-doc .ehr-table-wrap'))
  if (!wraps.length) return

  for (const w of wraps) {
    updateWrapFocusable(w)
  }

  if (typeof ResizeObserver !== 'undefined') {
    tableResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWrapFocusable(entry.target as HTMLElement)
      }
    })
    for (const w of wraps) {
      tableResizeObserver.observe(w)
    }
  }
}

function syncDocumentTheme(dark: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  const meta =
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-ehr-theme-color]') ??
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', dark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR)
  }
}

function onOpenExamDate(e: Event) {
  openExamDateDialog(e.currentTarget as HTMLElement | null)
}

onMounted(() => {
  loadState()
  syncRouteSearch()
  window.addEventListener('popstate', syncRouteSearch)
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionPreference.addEventListener('change', syncHeadingAnchors)
  syncHeadingAnchors()
  mounted.value = true
  syncDocumentTheme(isDark.value)
  nextTick(observeDocTables)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', syncRouteSearch)
  motionPreference?.removeEventListener('change', syncHeadingAnchors)
  tableResizeObserver?.disconnect()
  tableResizeObserver = null
})

watch(isDark, (dark) => {
  syncDocumentTheme(dark)
})

watch(
  () => route.path,
  () => {
    nextTick(observeDocTables)
  }
)
</script>

<template>
  <Layout>
    <template #nav-bar-content-after>
      <div class="ehr-nav-countdown-wrap">
        <button
          type="button"
          class="ehr-nav-countdown ehr-num"
          :aria-label="`距离目标考试日 ${examDate} 还有 ${daysLeft ?? '待计算'} 天，点击调整考试日期`"
          @click="onOpenExamDate"
        >
          距考 {{ daysLeft !== null ? daysLeft : '—' }} 天
        </button>
      </div>
    </template>

    <template #nav-screen-content-after>
      <div class="ehr-screen-countdown-wrap">
        <button
          type="button"
          class="ehr-screen-countdown ehr-num"
          :aria-label="`调整目标考试日期，当前 ${examDate}`"
          @click="onOpenExamDate"
        >
          <span class="ehr-screen-countdown-label">目标考试日 {{ examDate }}</span>
          <span class="ehr-screen-countdown-days">距考 {{ daysLeft !== null ? daysLeft : '—' }} 天</span>
        </button>
      </div>
    </template>
  </Layout>

  <ExamDateDialog />
</template>

<style scoped>
.ehr-nav-countdown-wrap {
  display: none;
  align-items: center;
  margin-left: var(--ehr-s-3);
}

@media (min-width: 1200px) {
  .ehr-nav-countdown-wrap {
    display: inline-flex;
  }
}

.ehr-nav-countdown {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 var(--ehr-s-3);
  border-radius: var(--ehr-r-sm);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface-subtle);
  color: var(--ehr-brand);
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.ehr-nav-countdown:hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-screen-countdown-wrap {
  margin-top: var(--ehr-s-4);
  padding-top: var(--ehr-s-4);
  border-top: 1px solid var(--ehr-border);
}

.ehr-screen-countdown {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  min-height: 44px;
  padding: var(--ehr-s-2) var(--ehr-s-4);
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface-subtle);
  color: var(--ehr-ink);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.ehr-screen-countdown:hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-screen-countdown-days {
  color: var(--ehr-brand);
  font-weight: 700;
  white-space: nowrap;
}
</style>

<style>
@media (prefers-reduced-motion: reduce) {
  .vp-doc :where(h1, h2, h3, h4, h5, h6)[id] {
    scroll-margin-top: calc(var(--vp-nav-height) + var(--ehr-s-12) + var(--ehr-s-6));
  }
}

/* 顶栏吸顶时，讲义目录条随之下移，保留两层导航的操作空间。 */
@media (max-width: 959px) {
  .Layout > header.VPNav {
    position: sticky;
  }

  .Layout > div.VPLocalNav {
    top: var(--vp-nav-height);
  }
}

/* 给科目链接、搜索和倒计时留足宽度，再切回桌面导航。 */
@media (768px <= width < 1200px) {
  .VPNavBar .content-body :is(.VPNavBarMenu, .VPNavBarExtra) {
    display: none;
  }

  .VPNavBar .content-body .VPNavBarHamburger {
    display: flex;
  }

  .Layout .VPNav .VPNavScreen {
    display: block;
  }
}
</style>
