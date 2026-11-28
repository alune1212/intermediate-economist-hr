<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { loadState, exportState, importState, resetState } from '../store'

const msg = ref('')
onMounted(loadState)

function doExport() {
  const blob = new Blob([exportState()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `economist-progress-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  msg.value = '已导出进度文件。'
}

async function doImport(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    importState(await file.text())
    msg.value = '导入成功。'
  } catch (err) {
    msg.value = '导入失败：' + (err as Error).message
  }
}

function doReset() {
  if (confirm('确定清空全部学习进度、错题和自测记录吗？此操作不可恢复。')) {
    resetState()
    msg.value = '已清空。'
  }
}
</script>

<template>
  <div class="ehr-card ehr-io">
    <strong>进度备份</strong>
    <span class="ehr-muted">进度只保存在当前浏览器里，建议定期导出备份。</span>
    <div class="ehr-quiz-actions">
      <button class="ehr-btn" @click="doExport">导出 JSON</button>
      <label class="ehr-btn">导入 JSON<input type="file" accept="application/json" hidden @change="doImport" /></label>
      <button class="ehr-btn danger" @click="doReset">清空</button>
      <span class="ehr-muted">{{ msg }}</span>
    </div>
  </div>
</template>
