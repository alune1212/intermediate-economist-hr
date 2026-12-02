<script setup lang="ts" generic="Key extends string">
import { shallowRef, watch } from 'vue'

const props = defineProps<{
  label: string
  tabs: readonly { key: Key; id: string; panelId: string; label: string; detail?: string }[]
}>()
const active = defineModel<Key>({ required: true })
const focused = shallowRef(active.value)
const buttons = new Map<Key, HTMLButtonElement | null>()

watch(active, (key) => {
  focused.value = key
  buttons.get(key)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
})

function activate(key: Key) {
  focused.value = key
  active.value = key
}

function onKeydown(event: KeyboardEvent, index: number) {
  const count = props.tabs.length
  let nextIndex: number
  switch (event.key) {
    case 'ArrowRight':
      nextIndex = (index + 1) % count
      break
    case 'ArrowLeft':
      nextIndex = (index + count - 1) % count
      break
    case 'Home':
      nextIndex = 0
      break
    case 'End':
      nextIndex = count - 1
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      activate(props.tabs[index].key)
      return
    default:
      return
  }
  event.preventDefault()
  const key = props.tabs[nextIndex].key
  focused.value = key
  buttons.get(key)?.focus()
}

function onFocusout(event: FocusEvent) {
  const list = event.currentTarget as HTMLElement
  if (!event.relatedTarget || !list.contains(event.relatedTarget as Node)) {
    focused.value = active.value
  }
}
</script>

<template>
  <div class="ehr-tablist" role="tablist" :aria-label="label" @focusout="onFocusout">
    <button
      v-for="(tab, index) in tabs"
      :key="tab.key"
      :id="tab.id"
      :ref="(element) => buttons.set(tab.key, element as HTMLButtonElement | null)"
      type="button"
      role="tab"
      class="ehr-tab"
      :aria-selected="active === tab.key"
      :aria-controls="tab.panelId"
      :tabindex="focused === tab.key ? 0 : -1"
      @click="activate(tab.key)"
      @keydown="onKeydown($event, index)"
    >
      {{ tab.label }}<span v-if="tab.detail" class="ehr-tab-scope">{{ tab.detail }}</span>
    </button>
  </div>
</template>

<style scoped>
@media (max-width: 480px) {
  .ehr-tab-scope {
    display: none;
  }
}
</style>
