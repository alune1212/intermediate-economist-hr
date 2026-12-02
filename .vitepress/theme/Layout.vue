<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import { useNav } from 'vitepress/dist/client/theme-default/composables/nav.js'
import { onContentUpdated, useData, useRoute } from 'vitepress'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DEFAULT_EXAM_DATE } from '../data/plan'
import { loadState, retryStorage, state, storageError } from './store'
import { daysToExam as daysLeft, startStudyClock } from './study-clock'
import { openExamDateDialog } from './dialog'
import { syncLocalNavVisibility, syncRouteSearch } from './navigation'
import { focusReading, initFocusReading, setFocusReading, syncFocusReadingClass } from './reading-focus'
import { observeScrollableTables } from './scrollable-tables'
import ExamDateDialog from './components/ExamDateDialog.vue'

const { Layout } = DefaultTheme
const { isDark, frontmatter, page } = useData()
const route = useRoute()
const { closeScreen, isScreenOpen } = useNav()

const mounted = ref(false)
const showFloatingFocusExit = ref(false)
const examDate = computed(() => (mounted.value && state.examDate ? state.examDate : DEFAULT_EXAM_DATE))
const isDocPage = computed(
  () => frontmatter.value.layout !== 'page' && frontmatter.value.layout !== 'home' && page.value.relativePath !== 'index.md'
)
let stopClock: (() => void) | undefined
let stopObservingTables: (() => void) | undefined
let localNavObserver: ResizeObserver | null = null

function syncFloatingFocusExit() {
  if (typeof window === 'undefined') return
  showFloatingFocusExit.value = focusReading.value && isDocPage.value && window.scrollY > 240
}

function observeLocalNav() {
  if (typeof document === 'undefined') return
  localNavObserver?.disconnect()
  localNavObserver = null
  const localNav = document.querySelector<HTMLElement>('.Layout > .VPLocalNav')
  syncLocalNavVisibility()
  if (localNav && typeof ResizeObserver !== 'undefined') {
    localNavObserver = new ResizeObserver(() => syncLocalNavVisibility())
    localNavObserver.observe(localNav)
  }
}

onContentUpdated(() => {
  observeLocalNav()
  observeDocTables()
})

function observeDocTables() {
  if (!mounted.value) return
  stopObservingTables?.()
  const wraps = Array.from(document.querySelectorAll<HTMLElement>('.vp-doc .ehr-table-wrap:not([data-ehr-self-managed])'))
  stopObservingTables = wraps.length ? observeScrollableTables(wraps).disconnect : undefined
}

function syncBrowserThemeColor(dark: boolean) {
  if (typeof document === 'undefined') return
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-ehr-theme-light]')
  if (!meta) return
  const color = dark ? meta.dataset.ehrThemeDark : meta.dataset.ehrThemeLight
  if (color) meta.content = color
}

function onOpenExamDate(e: Event) {
  openExamDateDialog(e.currentTarget as HTMLElement | null)
}

function onResize() {
  syncLocalNavVisibility()
  if (isScreenOpen.value && window.matchMedia('(min-width: 1200px)').matches) {
    closeScreen()
    const focus = document.activeElement
    if (focus === document.body || focus?.closest('#VPNavScreen, .VPNavBarHamburger')) {
      document.querySelector<HTMLElement>('.VPNavBarTitle .title')?.focus()
    }
  }
}

onMounted(() => {
  loadState()
  initFocusReading()
  stopClock = startStudyClock()
  syncRouteSearch()
  observeLocalNav()
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', syncFloatingFocusExit, { passive: true })
  mounted.value = true
  syncBrowserThemeColor(isDark.value)
  syncFocusReadingClass(focusReading.value && isDocPage.value)
  syncFloatingFocusExit()
  nextTick(() => {
    observeLocalNav()
    observeDocTables()
  })
})

onBeforeUnmount(() => {
  mounted.value = false
  stopClock?.()
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', syncFloatingFocusExit)
  localNavObserver?.disconnect()
  localNavObserver = null
  stopObservingTables?.()
  syncFocusReadingClass(false)
})

watch([focusReading, isDocPage, mounted], ([active, doc, ready]) => {
  syncFocusReadingClass(ready && active && doc)
  syncFloatingFocusExit()
})

// VitePress 会在站内换页时重建页头，待更新后重新应用当前主题色。
watch([isDark, () => route.data], ([dark]) => {
  syncBrowserThemeColor(dark)
}, { flush: 'post' })

watch(
  () => route.path,
  () => {
    if (mounted.value && storageError.value) retryStorage()
    observeLocalNav()
    nextTick(() => {
      observeLocalNav()
      observeDocTables()
    })
  },
  { flush: 'post' }
)
</script>

<template>
  <Layout>
    <template #layout-top>
      <div v-if="isDocPage" class="ehr-reading-progress" aria-hidden="true" />
      <button
        v-if="mounted && showFloatingFocusExit"
        type="button"
        class="ehr-focus-exit"
        @click="setFocusReading(false)"
      >
        退出专注精读
      </button>
    </template>

    <template #layout-bottom>
      <div v-if="storageError" :inert="isScreenOpen" class="ehr-storage-notice">
        <span role="alert">浏览器暂时无法读取或保存学习记录。本页修改仍可从首页导出备份。</span>
        <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="retryStorage">重试保存</button>
      </div>
    </template>

    <template #nav-bar-content-after>
      <div class="ehr-nav-countdown-wrap">
        <button
          type="button"
          class="ehr-nav-countdown ehr-num"
          :aria-label="`距考 ${daysLeft !== null ? daysLeft : '—'} 天，目标考试日 ${examDate}，调整考试日期`"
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
          :aria-label="`目标考试日 ${examDate} 距考 ${daysLeft !== null ? daysLeft : '—'} 天，调整考试日期`"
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
.ehr-storage-notice {
  position: fixed;
  inset: auto var(--ehr-s-4) var(--ehr-s-4);
  z-index: var(--vp-z-index-local-nav);
  margin-inline: auto;
  max-width: 46rem;
  padding: var(--ehr-s-3);
  display: flex;
  align-items: center;
  gap: var(--ehr-s-3);
  background: var(--ehr-surface);
  border: 1px solid var(--ehr-warn);
  border-radius: var(--ehr-r-sm);
}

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
  min-block-size: 36px;
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-sm);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface-subtle);
  color: var(--ehr-brand);
  font-size: var(--ehr-fs-sub);
  font-weight: 700;
  line-height: 1.5;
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
  min-block-size: 44px;
  padding: var(--ehr-s-2) var(--ehr-s-4);
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface-subtle);
  color: var(--ehr-ink);
  font-size: var(--ehr-fs-sm);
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
.vp-doc :where(h1, h3, h4, h5, h6)[id] {
  scroll-margin-top: var(--ehr-sticky-offset);
}

/* .vp-doc h2 自带 24px padding-top 与上分隔线，扣除内边距后与 VitePress scrollTo() 落点严格一致 */
.vp-doc h2[id] {
  scroll-margin-top: calc(var(--ehr-sticky-offset) - var(--ehr-s-6));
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
