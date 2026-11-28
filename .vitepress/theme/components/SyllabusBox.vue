<script setup lang="ts">
import { computed } from 'vue'
import { chapters, partOf } from '../../data/chapters'

const props = defineProps<{ id: string }>()
const c = computed(() => chapters.find((x) => x.id === props.id))
</script>

<template>
  <div v-if="c" class="ehr-card ehr-syllabus">
    <div class="ehr-syllabus-head">
      <span class="ehr-tag">{{ partOf(c).name }}</span>
      <span class="ehr-stars" :title="`考频重要度 ${c.stars}/5`">{{ '★'.repeat(c.stars) }}{{ '☆'.repeat(5 - c.stars) }}</span>
      <span class="ehr-tag ghost">教材 {{ c.edition }} 版</span>
    </div>
    <p><strong>大纲要求：</strong>{{ c.syllabus }}</p>
    <p v-if="c.changes2026"><strong>2026 版变动：</strong>{{ c.changes2026 }}</p>
    <p class="ehr-muted"><strong>本章各节：</strong>{{ c.sections.map((s, i) => `${i + 1}. ${s}`).join('　') }}</p>
  </div>
</template>
