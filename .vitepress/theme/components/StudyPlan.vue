<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { phases } from '../../data/plan'
import { today } from '../store'

const now = ref('')
onMounted(() => (now.value = today()))

const rows = computed(() =>
  phases.map((p) => {
    const state = !now.value ? 'future' : now.value > p.end ? 'past' : now.value >= p.start ? 'current' : 'future'
    let pct = 0
    if (state === 'past') pct = 100
    if (state === 'current') {
      const s = new Date(p.start).getTime()
      const e = new Date(p.end).getTime()
      pct = Math.round(((new Date(now.value).getTime() - s) / (e - s)) * 100)
    }
    return { ...p, state, pct }
  })
)
</script>

<template>
  <div class="ehr-plan">
    <div v-for="(p, i) in rows" :key="p.key" :class="['ehr-card', 'ehr-phase', p.state]">
      <div class="ehr-subject-head">
        <strong>阶段 {{ i + 1 }} · {{ p.name }}</strong>
        <span class="ehr-muted">{{ p.start }} → {{ p.end }}</span>
      </div>
      <div v-if="p.state === 'current'" class="ehr-bar thin"><div :style="{ width: p.pct + '%' }"></div></div>
      <p>{{ p.goal }}</p>
      <ul>
        <li v-for="t in p.tasks" :key="t">{{ t }}</li>
      </ul>
      <p class="ehr-muted"><strong>里程碑：</strong>{{ p.milestone }}</p>
      <span v-if="p.state === 'current'" class="ehr-tag">当前阶段</span>
      <span v-else-if="p.state === 'past'" class="ehr-tag ghost">已结束</span>
    </div>
  </div>
</template>
