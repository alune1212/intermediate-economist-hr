<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { state, loadState } from '../store'

withDefaults(defineProps<{ title: string; tag?: string }>(), { tag: '情景推演' })

const mounted = ref(false)
const peekOpen = ref(false)

onMounted(() => {
  loadState()
  mounted.value = true
})

watch(
  () => state.readingMode,
  () => {
    peekOpen.value = false
  }
)

const isReview = computed(() => mounted.value && state.readingMode === 'review')
const expanded = computed(() => !isReview.value || peekOpen.value)
</script>

<template>
  <div class="ehr-guided" :class="{ collapsed: !expanded }">
    <div
      class="ehr-guided-head"
      :class="{ clickable: isReview }"
      :role="isReview ? 'button' : undefined"
      :tabindex="isReview ? 0 : undefined"
      @click="isReview && (peekOpen = !peekOpen)"
      @keydown.enter.prevent="isReview && (peekOpen = !peekOpen)"
      @keydown.space.prevent="isReview && (peekOpen = !peekOpen)"
    >
      <div class="ehr-guided-title">
        <span class="ehr-guided-tag">{{ tag }}</span>
        <strong>{{ title }}</strong>
      </div>
      <span v-if="isReview" class="ehr-guided-toggle">{{ peekOpen ? '收起导学 ▲' : '点击展开导学 ▼' }}</span>
    </div>
    <div v-show="expanded" class="ehr-guided-body">
      <slot />
    </div>
  </div>
</template>
