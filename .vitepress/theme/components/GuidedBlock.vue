<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { state, loadState } from '../store'

withDefaults(defineProps<{ title: string; tag?: string }>(), { tag: '情景推演' })

const bodyId = useId()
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
    <button
      v-if="isReview"
      type="button"
      class="ehr-guided-head clickable"
      :aria-expanded="expanded"
      :aria-controls="bodyId"
      @click="peekOpen = !peekOpen"
    >
      <span class="ehr-guided-title">
        <span class="ehr-guided-tag">{{ tag }}</span>
        <strong>{{ title }}</strong>
      </span>
      <span class="ehr-guided-toggle">
        <span>{{ peekOpen ? '收起导学' : '展开导学' }}</span>
        <span class="ehr-chevron" :class="{ open: peekOpen }" aria-hidden="true" />
      </span>
    </button>

    <div v-else class="ehr-guided-head">
      <span class="ehr-guided-title">
        <span class="ehr-guided-tag">{{ tag }}</span>
        <strong>{{ title }}</strong>
      </span>
    </div>

    <div
      :id="bodyId"
      class="ehr-collapsible"
      :class="{ 'is-collapsed': !expanded }"
      :inert="!expanded || undefined"
      :aria-hidden="!expanded ? 'true' : undefined"
    >
      <div class="ehr-guided-body">
        <slot />
      </div>
    </div>
  </div>
</template>
