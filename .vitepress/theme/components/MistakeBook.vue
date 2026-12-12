<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import Quiz from './Quiz.vue'
import { loadQuiz, quizIds } from '../quiz'
import type { Unit } from '../quiz-core'
import { mistakeKey } from '../mistake-identity'
import { useMistakeQuizzes } from '../mistake-quizzes'
import { routeSearch } from '../navigation'
import { observeScrollableTables } from '../scrollable-tables'
import { removeMistake, state, stateVersion } from '../store'
import { chapterLink, chapters, subjects } from '../../data/chapters'

const ready = ref(false)
const filter = ref('all')
const showAllPoints = ref(false)
const session = ref<Unit[] | null>(null)
const sessionSeed = ref(0)
watch(stateVersion, () => { session.value = null })
const sessionNote = ref<HTMLElement | null>(null)
const retryButton = ref<HTMLButtonElement | null>(null)
const overview = ref<HTMLElement | null>(null)
const tableWrapEl = ref<HTMLElement | null>(null)
const { mistakes, unmatched, loading, failed, retryFailed } = useMistakeQuizzes(
  () => ready.value ? state.mistakes : undefined,
  quizIds,
  loadQuiz
)

onMounted(() => {
  ready.value = true
  watch(routeSearch, (search) => {
    const id = new URLSearchParams(search || window.location.search).get('chapter')
    filter.value = id && chapters.some((c) => c.id === id) ? id : 'all'
  }, { immediate: true })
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

watch([groups, loading, failed, filter], ([availableGroups]) => {
  if (!loading.value && !failed.value && filter.value !== 'all' && !availableGroups.some((group) => group.id === filter.value)) {
    filter.value = 'all'
  }
})

watch(filter, () => { showAllPoints.value = false })

watch(
  [tableWrapEl, groups],
  ([wrap], _, onCleanup) => {
    if (wrap) onCleanup(observeScrollableTables([wrap]).disconnect)
  },
  { flush: 'post' }
)

const nextUnits = computed(() => {
  if (loading.value || failed.value) return []
  return mistakes.value.filter((unit) => filter.value === 'all' || unit.chapter === filter.value)
})

const weakPoints = computed(() => {
  const points = new Map<string, {
    id: string
    title: string
    chapter: string
    units: Unit[]
    wrong: number
    reasons: Set<string>
  }>()
  for (const unit of nextUnits.value) {
    const id = `${unit.chapter}:${unit.point || unit.key}`
    const chapter = chapters.find((c) => c.id === unit.chapter)
    const point = points.get(id) ?? {
      id,
      title: unit.point || unit.stem,
      chapter: chapter ? `${subjects[chapter.subject].short} 第 ${chapter.no} 章` : unit.chapter,
      units: [] as Unit[],
      wrong: 0,
      reasons: new Set<string>()
    }
    const rec = state.mistakes[mistakeKey(unit)]
    point.units.push(unit)
    point.wrong += rec.wrong
    if (rec.reason) point.reasons.add(rec.reason)
    points.set(id, point)
  }
  return [...points.values()].sort((a, b) => b.wrong - a.wrong)
})

const remaining = computed(() =>
  session.value?.filter((unit) => state.mistakes[mistakeKey(unit)]) ?? []
)

async function retry() {
  if (loading.value) return
  const trigger = retryButton.value
  await retryFailed()
  if (trigger && !trigger.isConnected && document.activeElement === document.body) {
    overview.value?.focus()
  }
}

function start(units = nextUnits.value) {
  if (!units.length) return
  // 冻结本轮题目快照，确保重做中某题连对两次移出后本轮题单与解析保持稳定
  session.value = units.map((unit) => ({ ...unit }))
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
      <template v-if="mistakes.length">
        <strong class="ehr-mistake-title ehr-num">还有 {{ mistakes.length }} 题可以重做</strong>
        <div class="ehr-quiz-actions">
          <label for="ehr-mistake-filter" class="ehr-filter-label">重做范围</label>
          <select id="ehr-mistake-filter" v-model="filter">
            <option value="all">全部章节（{{ mistakes.length }} 题）</option>
            <option v-for="g in groups" :key="g.id" :value="g.id">
              {{ g.name }}（{{ g.count }} 题）
            </option>
          </select>
          <button type="button" class="ehr-btn-primary ehr-btn-compact" @click="start()">
            {{ session ? '按所选范围重做' : '开始重做' }}
          </button>
        </div>

        <h3>先练最常出错的考点</h3>
        <ol class="ehr-point-list">
          <li v-for="point in showAllPoints ? weakPoints : weakPoints.slice(0, 3)" :key="point.id">
            <div>
              <strong>{{ point.title }}</strong>
              <div class="ehr-muted ehr-num">
                {{ point.chapter }}，累计失分 {{ point.wrong }} 次
                <span v-if="point.reasons.size">，{{ [...point.reasons].join('、') }}</span>
              </div>
            </div>
            <button
              type="button"
              class="ehr-btn-outline ehr-btn-compact"
              :aria-label="`重练${point.title}，共 ${point.units.length} 题`"
              @click="start(point.units)"
            >
              重练 {{ point.units.length }} 题
            </button>
          </li>
        </ol>
        <button
          v-if="weakPoints.length > 3"
          type="button"
          class="ehr-text-action"
          :aria-expanded="showAllPoints"
          @click="showAllPoints = !showAllPoints"
        >
          {{ showAllPoints ? '收起其余考点' : `查看全部 ${weakPoints.length} 个考点` }}
        </button>
      </template>

      <div
        v-if="groups.length"
        ref="tableWrapEl"
        class="ehr-table-wrap"
        role="region"
        aria-label="各章节错题分布表"
        data-ehr-self-managed="true"
      >
        <table>
          <caption class="ehr-sr-only">各章节错题分布</caption>
          <thead>
            <tr>
              <th scope="col">章节</th>
              <th scope="col">待重做</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in groups" :key="g.id">
              <td><a :href="g.link" target="_blank" rel="noopener">{{ g.name }}<span class="ehr-sr-only">（新标签页）</span></a></td>
              <td class="ehr-num">{{ g.count }} 题</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-else-if="!unmatched.length" class="ehr-mistake-empty">
        错题本目前是空的。<a :href="withBase('/')">回首页选一章做自测</a>。
      </p>
      <details v-if="unmatched.length" class="ehr-unmatched-box">
        <summary>待核对的历史错题（{{ unmatched.length }} 条）</summary>
        <p class="ehr-muted">这些记录暂时无法与当前题库中的题目对应，可随备份保留，也可逐条移除。</p>
        <ul class="ehr-unmatched-list">
          <li v-for="[key, record] in unmatched" :key="key" class="ehr-unmatched-row">
            <span class="ehr-tag small ghost">{{ record.chapter }}</span>
            <code class="ehr-unmatched-key">{{ key }}</code>
            <span class="ehr-unmatched-count ehr-num">错 {{ record.wrong }} 次</span>
            <button type="button" class="ehr-text-action ehr-unmatched-remove" :aria-label="`移除历史错题 ${key}`" @click="removeMistake(key)">移除</button>
          </li>
        </ul>
      </details>
    </section>

    <div v-if="session && session.length" class="ehr-mistake-session">
      <p ref="sessionNote" class="ehr-session-note ehr-num" tabindex="-1">
        本轮重做共 {{ session.length }} 题。
      </p>
      <Quiz :key="sessionSeed" :units="session" mode="mistakes">
        <template #summary-actions>
          <button v-if="remaining.length" type="button" class="ehr-btn-primary ehr-btn-compact" @click="start(remaining)">
            再练本轮剩余 {{ remaining.length }} 题
          </button>
          <button v-if="mistakes.length" type="button" class="ehr-text-action" @click="overview?.focus()">选其他考点</button>
          <a v-else :href="withBase('/')" class="ehr-text-action">回首页继续学习</a>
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
  font-size: var(--ehr-fs-lg);
}

.ehr-quiz-actions select {
  max-width: 100%;
}

.ehr-point-list {
  list-style: none;
  padding: 0;
}

.ehr-point-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
  padding-block: var(--ehr-s-3);
  border-bottom: 1px solid var(--ehr-border);
  overflow-wrap: anywhere;
}

.ehr-point-list li > div {
  flex: 1 1 14rem;
}

.ehr-filter-label {
  font-size: var(--ehr-fs-sm);
  font-weight: 600;
  color: var(--ehr-ink);
}

.ehr-mistake-empty {
  margin: var(--ehr-s-3) 0 0 !important;
  font-size: var(--ehr-fs-body-sm);
  color: var(--ehr-ink-2);
}

.ehr-session-note {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: var(--ehr-fs-sm);
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-unmatched-box {
  margin-top: var(--ehr-s-4);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
}

.ehr-unmatched-box summary {
  cursor: pointer;
  min-block-size: 32px;
  padding-block: var(--ehr-s-1);
  font-size: var(--ehr-fs-sm);
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-unmatched-list {
  list-style: none;
  margin: var(--ehr-s-3) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-2);
}

.ehr-unmatched-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2) var(--ehr-s-3);
  padding: var(--ehr-s-2) var(--ehr-s-3);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-sm);
  background-color: var(--ehr-surface-subtle);
}

.ehr-unmatched-key {
  font-size: var(--ehr-fs-caption);
  color: var(--ehr-ink);
}

.ehr-unmatched-count {
  font-size: var(--ehr-fs-caption);
  color: var(--ehr-ink-2);
}

.ehr-unmatched-remove {
  margin-left: auto;
}
</style>
