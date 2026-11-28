<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import Quiz from './Quiz.vue'
import { quizIds, loadQuiz, flatten, type Unit } from '../quiz'
import { state, loadState } from '../store'
import { chapters, subjects, chapterLink } from '../../data/chapters'

const all = ref<Unit[]>([])
const loading = ref(true)
const filter = ref('all')
const session = ref<Unit[] | null>(null)

onMounted(async () => {
  loadState()
  const files = await Promise.all(quizIds.map((id) => loadQuiz(id)))
  all.value = files.flatMap((f) => (f ? flatten(f) : []))
  loading.value = false
})

const mistakes = computed(() => all.value.filter((u) => state.mistakes[u.key]))

const groups = computed(() => {
  const m = new Map<string, number>()
  for (const u of mistakes.value) m.set(u.chapter, (m.get(u.chapter) ?? 0) + 1)
  return chapters
    .filter((c) => m.has(c.id))
    .map((c) => ({ id: c.id, name: `${subjects[c.subject].short} 第 ${c.no} 章 ${c.title}`, link: withBase(chapterLink(c)), count: m.get(c.id)! }))
})

function start() {
  const list = mistakes.value.filter((u) => filter.value === 'all' || u.chapter === filter.value)
  session.value = list.map((u) => ({ ...u }))
}
</script>

<template>
  <div class="ehr-mistakes">
    <p v-if="loading" class="ehr-muted">加载中…</p>
    <template v-else>
      <div class="ehr-card">
        <div class="ehr-subject-head">
          <strong>错题 {{ mistakes.length }} 题</strong>
          <span class="ehr-muted">章节自测做错的题会自动收录；在这里连续做对 2 次后自动移出</span>
        </div>
        <table v-if="groups.length">
          <thead><tr><th>章节</th><th>错题数</th></tr></thead>
          <tbody>
            <tr v-for="g in groups" :key="g.id">
              <td><a :href="g.link">{{ g.name }}</a></td>
              <td>{{ g.count }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="mistakes.length" class="ehr-quiz-actions">
          <select v-model="filter">
            <option value="all">全部章节</option>
            <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
          </select>
          <button class="ehr-btn primary" @click="start">开始重做</button>
        </div>
      </div>
      <Quiz v-if="session" :units="session" mode="mistakes" />
      <p v-else-if="!mistakes.length" class="ehr-muted">错题本是空的。去章节页做自测吧！</p>
    </template>
  </div>
</template>
