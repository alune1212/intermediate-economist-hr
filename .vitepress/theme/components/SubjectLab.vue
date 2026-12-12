<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, useId } from 'vue'
import { state } from '../store'

const props = defineProps<{ id: string }>()
const labs = {
  'econ-02': {
    title: '咖啡卖得更多，曲线怎么画？',
    component: defineAsyncComponent(() => import('./CoffeeDemandLab.vue'))
  },
  'econ-24': {
    title: '只调最高薪，谁的工资还在正中间？',
    component: defineAsyncComponent(() => import('./SalaryMedianLab.vue'))
  },
  'hr-05': {
    title: '试用期超长，赔几个月？',
    component: defineAsyncComponent(() => import('./ProbationLab.vue'))
  },
  'hr-07': {
    title: '小吴的工单卡在哪一步？',
    component: defineAsyncComponent(() => import('./TicketDiagnosisLab.vue'))
  }
}
const lab = computed(() => Object.hasOwn(labs, props.id) ? labs[props.id as keyof typeof labs] : null)
const bodyId = useId()
const mounted = ref(false)
const expanded = ref(false)
const review = computed(() => mounted.value && state.readingMode === 'review')
const visible = computed(() => !review.value || expanded.value)
onMounted(() => { mounted.value = true })
</script>

<template>
  <section v-if="lab" class="subject-lab" :aria-label="lab.title">
    <div class="lab-title">
      <strong>{{ lab.title }}</strong>
      <button
        v-if="review"
        type="button"
        :aria-controls="bodyId"
        :aria-expanded="visible"
        @click="expanded = !expanded"
      >{{ visible ? '收起练习' : '展开练习' }}</button>
    </div>
    <div v-show="visible" :id="bodyId" class="lab-body">
      <component :is="lab.component" :key="id" />
    </div>
  </section>
</template>

<style scoped>
.subject-lab {
  margin-block: var(--ehr-s-5);
  padding: clamp(var(--ehr-s-3), 3vw, var(--ehr-s-5));
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
  color: var(--ehr-ink);
  background: var(--ehr-surface);
  font-size: var(--ehr-fs-base);
  font-variant-numeric: tabular-nums;
  line-height: 1.7;
}
.lab-title,
.subject-lab :deep(.lab-actions) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
}
.lab-title {
  justify-content: space-between;
  font-size: var(--ehr-fs-title-sm);
}
.lab-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ehr-s-3);
  margin-block-start: var(--ehr-s-3);
}
.subject-lab :deep(p) {
  margin: 0;
  line-height: inherit;
}
.subject-lab :deep(button) {
  padding: var(--ehr-s-2) var(--ehr-s-3);
  min-height: 44px;
  border: 1px solid var(--ehr-border-strong);
  border-radius: var(--ehr-r-sm);
  color: var(--ehr-ink-2);
  font: inherit;
  font-size: var(--ehr-fs-sm);
}
.subject-lab :deep(button:hover),
.subject-lab :deep(button[aria-pressed="true"]) {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
  background: var(--ehr-brand-soft);
}
.subject-lab :deep(button[aria-pressed="true"]) {
  box-shadow: inset 0 0 0 1px currentColor;
  font-weight: 650;
}
.subject-lab :deep(:is(button, input, a):focus-visible) {
  outline: 2px solid var(--ehr-brand);
  outline-offset: 3px;
}
.subject-lab :deep(.lab-note) {
  color: var(--ehr-ink-3);
  font-size: var(--ehr-fs-caption);
}
.subject-lab :deep(.lab-feedback) {
  background: var(--ehr-brand-soft);
  border-radius: var(--ehr-r-sm);
  padding: var(--ehr-s-3);
}
.subject-lab :deep(.lab-feedback strong) {
  color: var(--ehr-brand);
}
.subject-lab :deep(.lab-range) {
  display: grid;
  gap: var(--ehr-s-2);
  grid-template-columns: auto minmax(80px, 1fr);
  align-items: center;
  font-size: var(--ehr-fs-sm);
}
.subject-lab :deep(input[type="range"]) {
  width: 100%;
  min-width: 0;
  height: 44px;
  accent-color: var(--ehr-brand);
  cursor: pointer;
}
@media print {
  .subject-lab { display: none; }
}
</style>
