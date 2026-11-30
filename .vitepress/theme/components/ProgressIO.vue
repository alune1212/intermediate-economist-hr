<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { exportState, importState, loadState, resetState } from '../store'

const msg = ref('')
const isError = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

onMounted(loadState)

function doExport() {
  const blob = new Blob([exportState()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `economist-progress-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  isError.value = false
  msg.value = '已导出本地学习进度 JSON 文件。'
}

function triggerImport() {
  fileInput.value?.click()
}

async function doImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    importState(await file.text())
    isError.value = false
    msg.value = '导入成功，章节进度、复习记录、自测成绩、错题本与目标日期已同步。'
  } catch (err) {
    isError.value = true
    msg.value = '导入失败：' + (err as Error).message
  } finally {
    input.value = ''
  }
}

function doReset() {
  if (confirm('确定清空全部学习进度、错题和自测记录吗？此操作不可恢复。')) {
    resetState()
    isError.value = false
    msg.value = '已清空本地学习进度与错题记录。'
  }
}
</script>

<template>
  <section class="ehr-card ehr-io" aria-label="本地学习进度备份与恢复">
    <div class="ehr-io-head">
      <strong>本地进度备份与恢复</strong>
      <span class="ehr-muted">学习记录保存在当前浏览器（ehr:v1），换设备或清理缓存前可导出 JSON 备份。</span>
    </div>

    <div class="ehr-quiz-actions">
      <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="doExport">
        导出 JSON
      </button>
      <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="triggerImport">
        导入 JSON
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="ehr-sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="doImport"
      />
      <button type="button" class="ehr-btn danger ehr-btn-compact" @click="doReset">
        清空本地数据
      </button>
    </div>

    <p v-if="msg" class="ehr-io-msg" :class="{ error: isError }" role="status" aria-live="polite">
      {{ msg }}
    </p>
  </section>
</template>

<style scoped>
.ehr-io {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
}

.ehr-io-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--ehr-s-2) var(--ehr-s-3);
}

.ehr-io-head strong {
  font-size: 16px;
  color: var(--ehr-ink);
}

.ehr-io-msg {
  margin: 0 !important;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ehr-ok);
}

.ehr-io-msg.error {
  color: var(--ehr-bad);
}
</style>
