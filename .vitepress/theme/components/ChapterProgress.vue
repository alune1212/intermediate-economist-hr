<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { state, loadState, getProgress, setStatus, toggleReview, addDays, today, STATUS_LABEL, REVIEW_DAYS, type Status } from '../store'

const props = defineProps<{ id: string }>()
onMounted(loadState)

const rec = computed(() => (state.progress, getProgress(props.id)))
const statuses = Object.keys(STATUS_LABEL) as Status[]
const quiz = computed(() => state.quiz[props.id])
const now = computed(() => today())
</script>

<template>
  <div class="ehr-card ehr-progress">
    <div class="ehr-progress-row">
      <span class="ehr-label">学习状态</span>
      <div class="ehr-seg">
        <button v-for="s in statuses" :key="s" :class="['ehr-seg-btn', s, { active: rec.status === s }]" @click="setStatus(id, s)">
          {{ STATUS_LABEL[s] }}
        </button>
      </div>
    </div>
    <div class="ehr-progress-row">
      <span class="ehr-label">间隔复习</span>
      <label v-for="(d, i) in REVIEW_DAYS" :key="d" class="ehr-check">
        <input type="checkbox" :checked="rec.reviews[i]" @change="toggleReview(id, i)" />
        D+{{ d }}
        <small v-if="rec.firstDate" :class="{ due: !rec.reviews[i] && addDays(rec.firstDate, d) <= now }">
          {{ addDays(rec.firstDate, d) }}
        </small>
      </label>
      <span v-if="rec.firstDate" class="ehr-muted">首学 {{ rec.firstDate }}</span>
      <span v-if="quiz" class="ehr-muted">｜自测最佳 {{ quiz.best }}/{{ quiz.total }}</span>
    </div>
  </div>
</template>
