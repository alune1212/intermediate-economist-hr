<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import Quiz from './Quiz.vue'
import { loadQuiz, quizIds } from '../quiz'
import type { Unit } from '../quiz-core'
import { useMistakeQuizzes } from '../mistake-quizzes'
import { observeScrollableTables } from '../scrollable-tables'
import { removeMistake, state, stateVersion } from '../store'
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
const { mistakes, unmatched, loading, failed, retryFailed } = useMistakeQuizzes(
  () => ready.value ? state.mistakes : undefined,
  quizIds,
  loadQuiz
)

onMounted(() => {
  ready.value = true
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
  ([wrap], _, onCleanup) => {
    if (wrap) onCleanup(observeScrollableTables([wrap]).disconnect)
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
      >
        <table>
          <caption class="ehr-sr-only">各章节错题分布</caption>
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
  font-size: var(--ehr-fs-lg);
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
