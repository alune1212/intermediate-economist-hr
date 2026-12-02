<script setup lang="ts">
import { computed } from 'vue'
import type { Unit } from '../quiz-core'
import { OPTION_LETTERS } from './quiz-presentation'

const props = defineProps<{
  unit: Unit
  picked?: readonly number[]
  graded: boolean
  idScope: string
}>()
const emit = defineEmits<{ select: [index: number] }>()
const idPrefix = computed(() => `${props.idScope}-${props.unit.key}`)

function isPicked(index: number): boolean {
  return props.picked?.includes(index) ?? false
}

function optionClass(index: number) {
  const selected = isPicked(index)
  if (!props.graded) return { selected }
  const right = props.unit.answer.includes(index)
  return { selected, locked: true, right, wrong: selected && !right, missed: !selected && right }
}

function optionVerdict(index: number): string {
  if (!props.graded) return ''
  const selected = isPicked(index)
  const right = props.unit.answer.includes(index)
  if (selected && right) return '正确'
  if (selected && !right) return '误选'
  if (!selected && right) return props.unit.kind === 'single' ? '正确答案' : '漏选'
  return ''
}
</script>

<template>
  <div class="ehr-opt-list">
    <label
      v-for="(option, index) in unit.options"
      :key="index"
      :for="`ehr-opt-${idPrefix}-${index}`"
      class="ehr-opt-item"
      :class="optionClass(index)"
    >
      <input
        :id="`ehr-opt-${idPrefix}-${index}`"
        :type="unit.kind === 'single' ? 'radio' : 'checkbox'"
        :name="`ehr-name-${idPrefix}`"
        class="ehr-opt-input"
        :checked="isPicked(index)"
        :disabled="graded"
        @change="emit('select', index)"
      />
      <span class="ehr-opt-label">
        <span class="ehr-opt-letter">{{ OPTION_LETTERS[index] }}</span>
        <span class="ehr-opt-text">{{ option }}</span>
        <template v-if="optionVerdict(index)">
          <span class="ehr-sr-only">，</span>
          <span class="ehr-opt-verdict">{{ optionVerdict(index) }}</span>
        </template>
      </span>
    </label>
  </div>
</template>

<style scoped>
.ehr-opt-list {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
}

.ehr-opt-item {
  display: flex;
  align-items: flex-start;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-3) var(--ehr-s-4);
  border: 1.5px solid var(--ehr-border-strong);
  border-radius: var(--ehr-r-md);
  background-color: var(--ehr-surface);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.ehr-opt-item:has(.ehr-opt-input:focus-visible) {
  outline: 2.5px solid var(--ehr-brand);
  outline-offset: 2px;
}

.ehr-opt-item.locked {
  cursor: default;
}

.ehr-opt-item:not(.locked):hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-surface-hover);
}

.ehr-opt-item.selected:not(.locked) {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-opt-item.right {
  border-color: var(--ehr-ok-border);
  background-color: var(--ehr-ok-soft);
}

.ehr-opt-item.wrong {
  border-color: var(--ehr-bad-border);
  background-color: var(--ehr-bad-soft);
}

.ehr-opt-item.missed {
  border-style: dashed;
  border-color: var(--ehr-ok);
  background-color: var(--ehr-ok-soft);
}

.ehr-opt-input {
  width: 18px;
  height: 18px;
  margin-top: var(--ehr-s-1);
  flex-shrink: 0;
  cursor: pointer;
  accent-color: var(--ehr-brand);
}

.ehr-opt-input:focus-visible {
  outline: none !important;
}

.ehr-opt-input:disabled {
  cursor: default;
}

.ehr-opt-label {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: var(--ehr-s-2);
  font-size: var(--ehr-fs-base);
  line-height: 1.6;
  color: var(--ehr-ink);
}

.ehr-opt-text {
  flex: 1;
  min-width: 0;
}

.ehr-opt-verdict {
  flex-shrink: 0;
  margin-left: auto;
  padding: 0 var(--ehr-s-2);
  border-radius: var(--ehr-r-pill);
  font-size: var(--ehr-fs-xs);
  font-weight: 700;
  white-space: nowrap;
  background-color: var(--ehr-surface);
}

.ehr-opt-item.right .ehr-opt-verdict {
  color: var(--ehr-ok);
  border: 1px solid var(--ehr-ok-border);
}

.ehr-opt-item.wrong .ehr-opt-verdict {
  color: var(--ehr-bad);
  border: 1px solid var(--ehr-bad-border);
}

.ehr-opt-item.missed .ehr-opt-verdict {
  color: var(--ehr-ok);
  border: 1px dashed var(--ehr-ok);
}

.ehr-opt-item.locked .ehr-opt-label {
  cursor: default;
}

.ehr-opt-letter {
  font-weight: 700;
  color: var(--ehr-brand);
  min-width: 18px;
}
</style>
