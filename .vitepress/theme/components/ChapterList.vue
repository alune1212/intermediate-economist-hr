<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { withBase } from 'vitepress'
import { chapters, parts, chapterLink, type Subject } from '../../data/chapters'
import { state, loadState, getProgress, STATUS_LABEL } from '../store'

const props = defineProps<{ subject: Subject }>()
onMounted(loadState)

const groups = computed(() =>
  parts
    .filter((p) => p.subject === props.subject)
    .map((p) => ({
      name: p.name,
      rows: chapters
        .filter((c) => c.part === p.key)
        .map((c) => ({ c, link: withBase(chapterLink(c)), status: getProgress(c.id).status, quiz: state.quiz[c.id] }))
    }))
)
</script>

<template>
  <div class="ehr-chapter-list">
    <div v-for="g in groups" :key="g.name">
      <h3>{{ g.name }}</h3>
      <table>
        <thead>
          <tr><th>章</th><th>章名</th><th>考频</th><th>节</th><th>状态</th><th>自测最佳</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in g.rows" :key="r.c.id">
            <td>{{ r.c.no }}</td>
            <td><a :href="r.link">{{ r.c.title }}</a></td>
            <td class="ehr-stars">{{ '★'.repeat(r.c.stars) }}</td>
            <td>{{ r.c.sections.length }}</td>
            <td><span :class="['ehr-status', r.status]">{{ STATUS_LABEL[r.status] }}</span></td>
            <td>{{ r.quiz ? `${r.quiz.best}/${r.quiz.total}` : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
