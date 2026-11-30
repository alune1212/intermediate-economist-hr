<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  state,
  loadState,
  getProgress,
  setStatus,
  toggleReview,
  setReadingMode,
  addDays,
  today,
  STATUS_LABEL,
  REVIEW_DAYS,
  type Status
} from '../store'

const props = defineProps<{ id: string }>()
const mounted = ref(false)
onMounted(() => {
  loadState()
  mounted.value = true
})

const rec = computed(() => (state.progress, getProgress(props.id)))
const statuses = Object.keys(STATUS_LABEL) as Status[]
const quiz = computed(() => state.quiz[props.id])
const now = computed(() => today())
const mode = computed(() => (mounted.value ? state.readingMode : 'guided'))
</script>

<template>
  <div class="ehr-card ehr-progress">
    <div class="ehr-progress-row">
      <span class="ehr-label">学习状态</span>
      <div class="ehr-seg">
        <button v-for="s in statuses" :key="s" type="button" :class="['ehr-seg-btn', s, { active: rec.status === s }]" @click="setStatus(id, s)">
          {{ STATUS_LABEL[s] }}
        </button>
      </div>
    </div>
    <div class="ehr-progress-row">
      <span class="ehr-label">阅读模式</span>
      <div class="ehr-seg">
        <button type="button" class="ehr-seg-btn" :class="{ active: mode === 'guided' }" @click="setReadingMode('guided')">
          导学模式
        </button>
        <button type="button" class="ehr-seg-btn" :class="{ active: mode === 'review' }" @click="setReadingMode('review')">
          背诵模式
        </button>
      </div>
      <span class="ehr-muted">
        {{ mode === 'guided' ? '展开案例推导与节内快练，适合一轮精学' : '收起故事铺垫，聚焦考点骨架与速记复盘' }}
      </span>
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
