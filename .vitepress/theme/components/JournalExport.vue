<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import './journal.css'

const props = defineProps<{ text: string, filename: string, label: string }>()
const manual = ref<HTMLTextAreaElement>()
const fallback = ref(false)
const status = ref('')

watch(() => props.text, () => {
  status.value = ''
  fallback.value = false
})

async function showText() {
  fallback.value = true
  status.value = '请在下面的文本框里手动复制。'
  await nextTick()
  manual.value?.focus()
  manual.value?.select()
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
    fallback.value = false
    status.value = '已复制' + props.label
  } catch {
    await showText()
  }
}

function download() {
  try {
    const blob = new Blob([props.text], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = props.filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch {
    void showText()
  }
}
</script>

<template>
  <div class="journal-actions">
    <button type="button" class="ehr-btn-outline" @click="copy">复制{{ label }}</button>
    <button type="button" class="ehr-btn-outline" @click="download">导出{{ label }}</button>
    <span role="status" class="ehr-muted">{{ status }}</span>
    <textarea v-if="fallback" ref="manual" :aria-label="label + '全文'" :value="text" rows="6" readonly />
  </div>
</template>
