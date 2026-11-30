<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import Quiz from './Quiz.vue'
import { flatten, loadQuiz, quizIds, type Unit } from '../quiz'
import { loadState, state } from '../store'
import { chapterLink, chapters, subjects } from '../../data/chapters'

const all = ref<Unit[]>([])
const loading = ref(true)
const filter = ref('all')
const session = ref<Unit[] | null>(null)
const sessionSeed = ref(0)

onMounted(async () => {
  loadState()
  const files = await Promise.all(quizIds.map((id) => loadQuiz(id)))
  all.value = files.flatMap((f) => (f ? flatten(f) : []))
  loading.value = false
})

const mistakes = computed(() => all.value.filter((u) => Boolean(state.mistakes[u.key])))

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
  if (filter.value !== 'all' && !availableGroups.some((group) => group.id === filter.value)) {
    filter.value = 'all'
  }
})

function start() {
  const list = mistakes.value.filter((u) => filter.value === 'all' || u.chapter === filter.value)
  if (!list.length) return
  // 冻结本轮题目快照，确保重做中某题连对两次移出后本轮题单与解析保持稳定
  session.value = list.map((u) => ({ ...u }))
  sessionSeed.value++
}
</script>

<template>
  <div class="ehr-mistakes">
    <p v-if="loading" class="ehr-muted">正在加载错题库…</p>
    <template v-else>
      <section class="ehr-card ehr-mistake-summary" aria-label="错题本概览">
        <div class="ehr-subject-head">
          <div class="ehr-mistake-title">
            <strong class="ehr-num">当前错题 {{ mistakes.length }} 题</strong>
            <span class="ehr-tag small ghost">连续答对 2 次自动移出</span>
          </div>
          <span class="ehr-muted">章节自测中未满分的题目会自动收录至此，可按章或全量重做</span>
        </div>

        <div
          v-if="groups.length"
          class="ehr-table-wrap"
          role="region"
          aria-label="各章节错题分布表"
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

        <p v-else class="ehr-mistake-empty">
          错题本目前是空的。前往任意章节讲义完成随堂自测后，未满分的题目会自动汇总到这里。
        </p>
      </section>

      <div v-if="session && session.length" class="ehr-mistake-session">
        <p class="ehr-session-note ehr-num">
          本轮重做题单已锁定（共 {{ session.length }} 题）：答满 2 次移出错题本后，本轮解析仍保留查看。
        </p>
        <Quiz :key="sessionSeed" :units="session" mode="mistakes" />
      </div>
    </template>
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
