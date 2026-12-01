<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { state, loadState } from '../store'

const props = withDefaults(
  defineProps<{
    stem: string
    options: string[]
    answer: number
    explain: string
    basis?: string
    title?: string
  }>(),
  { title: '边读边断' }
)

const mounted = ref(false)
const picked = ref<number | null>(null)
const liveVerdict = ref('')
const optionRefs = ref<(HTMLButtonElement | null)[]>([])
const letters = 'ABCDE'

onMounted(() => {
  loadState()
  mounted.value = true
})

const isReview = computed(() => mounted.value && state.readingMode === 'review')
const isRight = computed(() => picked.value === props.answer)

function setOptRef(index: number, el: unknown) {
  optionRefs.value[index] = el as HTMLButtonElement | null
}

function optClass(i: number) {
  if (picked.value === null) return {}
  return {
    selected: picked.value === i,
    right: i === props.answer,
    wrong: picked.value === i && i !== props.answer
  }
}

function selectOption(i: number) {
  picked.value = i
  const chosen = letters[i] ?? String(i + 1)
  const correct = letters[props.answer] ?? String(props.answer + 1)
  liveVerdict.value =
    i === props.answer
      ? `已选 ${chosen}，判断准确。`
      : `已选 ${chosen}，判断有误，正确选项是 ${correct}。`
}

function resetChoice() {
  picked.value = null
  liveVerdict.value = '已清空本题选择，可重新作答。'
  nextTick(() => {
    optionRefs.value[0]?.focus()
  })
}
</script>

<template>
  <div v-show="!isReview" class="ehr-quick-check">
    <p class="ehr-sr-only" role="status" aria-live="polite" aria-atomic="true">{{ liveVerdict }}</p>

    <div class="ehr-quick-head">
      <div class="ehr-quick-head-title">
        <span class="ehr-tag small">即学即练</span>
        <strong>{{ title }}</strong>
      </div>
      <button v-if="picked !== null" type="button" class="ehr-link-btn" @click="resetChoice">
        重选
      </button>
    </div>

    <p class="ehr-quick-stem">{{ stem }}</p>

    <div class="ehr-quick-opts" role="group" :aria-label="title">
      <button
        v-for="(opt, i) in options"
        :key="i"
        :ref="(el) => setOptRef(i, el)"
        type="button"
        class="ehr-quick-opt"
        :class="optClass(i)"
        :aria-pressed="picked === i"
        @click="selectOption(i)"
      >
        <span class="ehr-opt-letter">{{ letters[i] }}</span>
        <span class="ehr-quick-opt-body">{{ opt }}</span>
        <span
          v-if="picked !== null && (i === answer || picked === i)"
          class="ehr-quick-opt-verdict"
          aria-hidden="true"
        >
          {{ i === answer ? '正确' : '误选' }}
        </span>
      </button>
    </div>

    <div v-if="picked !== null" class="ehr-explain" :class="{ ok: isRight }">
      <div>
        <strong>{{ isRight ? '判断准确' : `再看一眼：正确选项是 ${letters[answer]}` }}</strong>
      </div>
      <div class="ehr-quick-explain-text">{{ explain }}</div>
      <p v-if="basis" class="ehr-explain-basis">
        <strong>依据：</strong>{{ basis }}
      </p>
    </div>
  </div>
</template>
