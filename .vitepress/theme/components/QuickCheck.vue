<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { state, loadState } from '../store'
import SourceBadge from './SourceBadge.vue'

const props = withDefaults(
  defineProps<{
    stem: string
    options: string[]
    answer: number
    explain: string
    basis: string
    title?: string
  }>(),
  { title: '边读边断' }
)

const mounted = ref(false)
const picked = ref<number | null>(null)
const letters = 'ABCD'

onMounted(() => {
  loadState()
  mounted.value = true
})

const isReview = computed(() => mounted.value && state.readingMode === 'review')
const isRight = computed(() => picked.value === props.answer)

function optClass(i: number) {
  if (picked.value === null) return {}
  return {
    selected: picked.value === i,
    right: i === props.answer,
    wrong: picked.value === i && i !== props.answer
  }
}
</script>

<template>
  <div v-show="!isReview" class="ehr-quick-check">
    <div class="ehr-quick-head">
      <div>
        <span class="ehr-tag small">即学即练</span>
        <strong>{{ title }}</strong>
      </div>
      <button v-if="picked !== null" type="button" class="ehr-link-btn" @click="picked = null">重选</button>
    </div>
    <p class="ehr-quick-stem">{{ stem }}</p>
    <ul class="ehr-opts ehr-quick-opts">
      <li v-for="(opt, i) in options" :key="i" :class="optClass(i)" @click="picked = i">
        <span class="ehr-opt-letter">{{ letters[i] }}</span>{{ opt }}
      </li>
    </ul>
    <div v-if="picked !== null" class="ehr-explain" :class="{ ok: isRight }">
      <div>
        <strong>{{ isRight ? '✔ 判断准确' : `✘ 再看一眼：正确选项是 ${letters[answer]}` }}</strong>
      </div>
      <div class="ehr-quick-explain-text">{{ explain }}</div>
      <div class="ehr-explain-basis">
        <SourceBadge :text="basis" />
      </div>
    </div>
  </div>
</template>
