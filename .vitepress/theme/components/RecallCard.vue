<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { rateCard, state, stateVersion } from '../store'
import type { CardRating } from '../study-state'

const props = defineProps<{ id: string; number: number; prompt: string }>()
const key = computed(() => props.id + ':' + props.number)
const levels = { known: '想起来了', unsure: '不确定', again: '还要再练' } as const
const mounted = ref(false)
const opened = ref(false)
const answerId = useId()
const level = computed(() => state.ratings?.[key.value]?.level)
function record(rating: CardRating['level']) {
  rateCard(key.value, rating)
  opened.value = false
  trigger.value?.focus()
}
const trigger = ref<HTMLButtonElement>()
watch(stateVersion, () => { opened.value = false })
onMounted(() => { mounted.value = true })
</script>

<template>
  <span :id="'recall-' + number" class="ehr-recall" :class="{ ready: mounted }">
    <button
      v-if="mounted" ref="trigger" type="button" class="ehr-recall-prompt"
      :aria-controls="answerId" :aria-expanded="opened" @click="opened = !opened"
    >
      <span>{{ number }}. {{ prompt }}</span>
      <span class="ehr-recall-result" aria-live="polite">
        {{ opened ? '收起' : level ? levels[level] : '看答案' }}
      </span>
    </button>
    <span :id="answerId" class="ehr-recall-answer" @click.prevent :class="{ concealed: mounted && !opened }">
      <slot />
    </span>
    <span v-if="mounted && opened" class="ehr-recall-rate" role="group" aria-label="这道题回想得怎么样">
      <button
        v-for="(name, value) in levels" :key="value" type="button" class="ehr-link-btn"
        :aria-pressed="value === level" @click="record(value)"
      >{{ name }}</button>
    </span>
  </span>
</template>

<style scoped>
.ehr-recall {
  display: block;
  scroll-margin-top: var(--ehr-sticky-offset);
}
.ehr-recall.ready {
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
  background: var(--ehr-surface);
}
.ehr-recall-prompt, .ehr-recall-rate {
  display: flex;
  align-items: center;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-3) var(--ehr-s-4);
}
.ehr-recall-prompt {
  width: 100%;
  justify-content: space-between;
  font-size: var(--ehr-fs-md);
  line-height: 1.65;
  font-weight: 600;
  text-align: start;
  color: var(--ehr-ink);
}
.ehr-recall-result {
  flex: none;
  color: var(--ehr-brand);
  font-size: var(--ehr-fs-sm);
}
.ehr-recall-rate {
  flex-wrap: wrap;
}
.ehr-recall-rate button[aria-pressed="true"] {
  background-color: var(--ehr-brand-soft);
}
.ready :deep(.ehr-flashcard-item) {
  border: 0;
  background: var(--ehr-surface-subtle);
  cursor: text;
}
.ready :deep(.ehr-flashcard-check) {
  display: none;
}
@media screen {
  .concealed { display: none; }
}
@media print {
  .ehr-recall-rate, .ehr-recall-result { display: none; }
  .ehr-recall { break-inside: avoid; }
}
</style>
