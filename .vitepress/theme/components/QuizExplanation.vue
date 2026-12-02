<script setup lang="ts">
import { ref } from 'vue'
import { ORIGIN_LABEL, type Unit } from '../quiz-core'
import type { GradedResult } from '../quiz-session'
import { formatAnswer, gradeVerdict } from './quiz-presentation'

defineProps<{ unit: Unit; grade: GradedResult }>()
const explanation = ref<HTMLElement | null>(null)

defineExpose({
  focus: () => explanation.value?.focus()
})
</script>

<template>
  <div ref="explanation" class="ehr-explain" :class="[grade.status]">
    <div class="ehr-explain-head ehr-num">
      <strong>{{ gradeVerdict(grade) }}</strong>
      <span>标准答案：{{ formatAnswer(unit) }}</span>
      <span v-if="unit.point" class="ehr-explain-point">考点：{{ unit.point }}</span>
      <span
        v-if="unit.origin"
        class="ehr-tag small ehr-explain-origin"
      >
        {{ ORIGIN_LABEL[unit.origin] }}
      </span>
    </div>
    <p v-if="grade.removedFromMistakes" class="ehr-explain-removed">
      已连续 2 次答对本题，已自动从错题本移出（本轮解析仍保留供复盘）。
    </p>
    <p class="ehr-explain-body">{{ unit.explain }}</p>
    <p v-if="unit.basis" class="ehr-explain-basis">
      <strong>依据：</strong>{{ unit.basis }}
    </p>
  </div>
</template>

<style scoped>
.ehr-explain {
  margin-top: var(--ehr-s-5);
  padding: var(--ehr-s-4) var(--ehr-s-5);
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-bad-border);
  background-color: var(--ehr-bad-soft);
}

.ehr-explain.correct {
  border-color: var(--ehr-ok-border);
  background-color: var(--ehr-ok-soft);
}

.ehr-explain.partial {
  border-color: var(--ehr-warn-border);
  background-color: var(--ehr-warn-soft);
}

.ehr-explain-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  margin-bottom: var(--ehr-s-2);
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink);
}

.ehr-explain-point {
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-sub);
}

.ehr-explain-origin {
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  color: var(--ehr-ink-2);
}

.ehr-explain-removed {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: var(--ehr-fs-sub);
  font-weight: 700;
  color: var(--ehr-ok);
}

.ehr-explain-body {
  margin: 0 !important;
  font-size: var(--ehr-fs-body-sm);
  line-height: 1.75;
  color: var(--ehr-ink);
}
</style>
