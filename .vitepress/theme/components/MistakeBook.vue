<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import Quiz from './Quiz.vue'
import { loadQuiz, quizIds, type Unit } from '../quiz'
import { useMistakeQuizzes } from '../mistake-quizzes'
import { loadState, state, stateVersion } from '../store'
import { chapterLink, chapters, subjects } from '../../data/chapters'

const ready = ref(false)
const filter = ref('all')
const session = ref<Unit[] | null>(null)
const sessionSeed = ref(0)
watch(stateVersion, () => { session.value = null })
const sessionNote = ref<HTMLElement | null>(null)
const retryButton = ref<HTMLButtonElement | null>(null)
const overview = ref<HTMLElement | null>(null)
const tableWrapEl = ref<HTMLElement | null>(null)
const tableOverflows = ref(false)
let tableResizeObserver: ResizeObserver | null = null
const { mistakes, unmatched, loading, failed, retryFailed } = useMistakeQuizzes(
  () => ready.value ? state.mistakes : undefined,
  quizIds,
  loadQuiz
)

function syncTableOverflow() {
  const el = tableWrapEl.value
  if (!el) {
    tableOverflows.value = false
    return
  }
  tableOverflows.value = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
}

function observeMistakeTable() {
  tableResizeObserver?.disconnect()
  tableResizeObserver = null
  const el = tableWrapEl.value
  if (!el) {
    tableOverflows.value = false
    return
  }
  syncTableOverflow()
  if (typeof ResizeObserver !== 'undefined') {
    tableResizeObserver = new ResizeObserver(syncTableOverflow)
    tableResizeObserver.observe(el)
    if (el.firstElementChild) {
      tableResizeObserver.observe(el.firstElementChild)
    }
  }
}

onMounted(() => {
  loadState()
  ready.value = true
  window.addEventListener('resize', syncTableOverflow)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncTableOverflow)
  tableResizeObserver?.disconnect()
  tableResizeObserver = null
})

const groups = computed(() => {
  const counts = new Map<string, number>()
  for (const u of mistakes.value) {
    counts.set(u.chapter, (counts.get(u.chapter) ?? 0) + 1)
  }
  return chapters
    .filter((c) => counts.has(c.id))
    .map((c) => ({
      id: c.id,
      name: `${subjects[c.subject].short} 第 ${c.no} 章 ${c.title}`,
      link: withBase(chapterLink(c)),
      count: counts.get(c.id)!
    }))
})

watch(groups, (availableGroups) => {
  if (!loading.value && !failed.value && filter.value !== 'all' && !availableGroups.some((group) => group.id === filter.value)) {
    filter.value = 'all'
  }
})

watch(
  [tableWrapEl, groups],
  () => {
    observeMistakeTable()
  },
  { flush: 'post' }
)

const nextUnits = computed(() => {
  if (loading.value || failed.value) return []
  return mistakes.value.filter((unit) => filter.value === 'all' || unit.chapter === filter.value)
})

async function retry() {
  if (loading.value) return
  const trigger = retryButton.value
  await retryFailed()
  if (trigger && !trigger.isConnected && document.activeElement === document.body) {
    overview.value?.focus()
  }
}

function start() {
  if (!nextUnits.value.length) return
  // 冻结本轮题目快照，确保重做中某题连对两次移出后本轮题单与解析保持稳定
  session.value = nextUnits.value.map((unit) => ({ ...unit }))
  sessionSeed.value++
  nextTick(() => sessionNote.value?.focus())
}
</script>

<template>
  <div class="ehr-mistakes">
    <div v-if="failed">
      <p v-if="!loading" role="alert">部分错题题库加载失败，请联网后重试。</p>
      <button
        ref="retryButton"
        type="button"
        class="ehr-btn-primary ehr-btn-compact"
        :aria-disabled="loading"
        @click="retry"
      >
        重试加载
      </button>
    </div>
    <p v-if="loading" class="ehr-muted" role="status">正在加载错题库…</p>
    <section v-else-if="!failed" ref="overview" class="ehr-card ehr-mistake-summary" tabindex="-1" aria-label="错题本概览">
      <div class="ehr-subject-head">
        <div class="ehr-mistake-title">
          <strong class="ehr-num">可重做错题 {{ mistakes.length }} 题</strong>
          <span class="ehr-tag small ghost">重做答对且累计连对满 2 次移出</span>
        </div>
        <span class="ehr-muted">章节自测中未满分的题目会自动收录至此，可按章或全量重做</span>
      </div>

      <div
        v-if="groups.length"
        ref="tableWrapEl"
        class="ehr-table-wrap"
        role="region"
        aria-label="各章节错题分布表"
        data-ehr-self-managed="true"
        :tabindex="tableOverflows ? 0 : undefined"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">章节</th>
              <th scope="col">待消灭错题数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in groups" :key="g.id">
              <td><a :href="g.link">{{ g.name }}</a></td>
              <td class="ehr-num">{{ g.count }} 题</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="mistakes.length" class="ehr-quiz-actions">
        <label for="ehr-mistake-filter" class="ehr-filter-label">重做范围</label>
        <select id="ehr-mistake-filter" v-model="filter">
          <option value="all">全部章节（{{ mistakes.length }} 题）</option>
          <option v-for="g in groups" :key="g.id" :value="g.id">
            {{ g.name }}（{{ g.count }} 题）
          </option>
        </select>
        <button type="button" class="ehr-btn-primary ehr-btn-compact" @click="start">
          {{ session ? '开启新一轮重做' : '开始重做' }}
        </button>
      </div>

      <p v-else-if="!unmatched.length" class="ehr-mistake-empty">
        错题本目前是空的。前往任意章节讲义完成随堂自测后，未满分的题目会自动汇总到这里。
      </p>
      <details v-if="unmatched.length">
        <summary>待核对的历史错题（{{ unmatched.length }} 条）</summary>
        <p>这些记录暂时无法与当前题库中的题目对应，可随备份保留，也可逐条移除。</p>
        <ul>
          <li v-for="[key, record] in unmatched" :key="key">
            {{ record.chapter }} · {{ key }} · 错 {{ record.wrong }} 次
            <button type="button" class="ehr-text-action" :aria-label="`移除历史错题 ${key}`" @click="delete state.mistakes[key]">移除</button>
          </li>
        </ul>
      </details>
    </section>

    <div v-if="session && session.length" class="ehr-mistake-session">
      <p ref="sessionNote" class="ehr-session-note ehr-num" tabindex="-1">
        本轮重做共 {{ session.length }} 题。章节自测与错题重做均累计连对，未满分会清零。重做答对且累计连对达到 2 次时移出，本轮解析仍可查看。
      </p>
      <Quiz :key="sessionSeed" :units="session" mode="mistakes">
        <template v-if="nextUnits.length" #summary-actions>
          <button type="button" class="ehr-btn-primary ehr-btn-compact" @click="start">
            开启新一轮重做
          </button>
        </template>
      </Quiz>
    </div>
  </div>
</template>

<style scoped>
.ehr-mistakes {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-5);
}

.ehr-mistake-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
  font-size: 18px;
}

.ehr-filter-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ehr-ink);
}

.ehr-mistake-empty {
  margin: var(--ehr-s-3) 0 0 !important;
  font-size: 14.5px;
  color: var(--ehr-ink-2);
}

.ehr-session-note {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ehr-ink-2);
}
</style>
