<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { cancelPendingDialogClose, closeModalDialog, openModalDialog, restoreOpenerFocus } from '../dialog'
import { exportState, importState, loadState, resetState, state, storageError } from '../store'

const confirmTitleId = useId()
const msg = ref('')
const isError = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const confirmDialogEl = ref<HTMLDialogElement | null>(null)
const openerEl = ref<HTMLElement | null>(null)
let confirmArmed = false

const studiedCount = computed(
  () => Object.values(state.progress).filter((rec) => rec.status !== 'todo').length
)
const reviewedCount = computed(() =>
  Object.values(state.progress).reduce(
    (sum, rec) => sum + (Array.isArray(rec.reviews) ? rec.reviews.filter(Boolean).length : 0),
    0
  )
)
const quizCount = computed(() => Object.keys(state.quiz).length)
const mistakeCount = computed(() => Object.keys(state.mistakes).length)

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
    await importState(await file.text())
    isError.value = storageError.value
    msg.value = storageError.value ? '备份已在本页恢复，浏览器暂未保存。' : '已恢复并保存备份中的学习记录与设置。'
  } catch (err) {
    isError.value = true
    msg.value = '导入失败：' + (err as Error).message
  } finally {
    input.value = ''
  }
}

function openResetConfirm(e: Event) {
  const el = confirmDialogEl.value
  if (!el) return
  openerEl.value =
    (e.currentTarget as HTMLElement | null) ??
    (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null)
  confirmArmed = true
  openModalDialog(el)
}

function onCancelReset() {
  confirmArmed = false
  closeModalDialog(confirmDialogEl.value, 'cancel')
}

function onConfirmReset() {
  const el = confirmDialogEl.value
  if (!confirmArmed || !el || !el.open || el.hasAttribute('data-closing')) return
  confirmArmed = false
  cancelPendingDialogClose(el)
  resetState()
  isError.value = false
  msg.value = '已清空本页学习进度与错题记录。'
  el.close('confirm')
}

function handleConfirmClose() {
  const el = confirmDialogEl.value
  if (!el || el.open) return
  confirmArmed = false
  el.returnValue = ''
  restoreOpenerFocus(openerEl.value)
}
</script>

<template>
  <section class="ehr-card ehr-io" aria-label="本地学习进度备份与恢复">
    <div class="ehr-io-head">
      <strong>本地进度备份与恢复</strong>
      <span class="ehr-muted">学习记录保存在当前浏览器。新版会自动迁移旧进度，请刷新其他已打开的学习页后继续。换设备或清理缓存前可导出 JSON 备份。</span>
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
      <button type="button" class="ehr-btn danger ehr-btn-compact" @click="openResetConfirm">
        清空本地数据
      </button>
    </div>

    <p v-if="msg" class="ehr-io-msg" :class="{ error: isError }" role="status" aria-live="polite">
      {{ msg }}
    </p>

    <dialog
      ref="confirmDialogEl"
      class="ehr-dialog compact"
      closedby="closerequest"
      :aria-labelledby="confirmTitleId"
      @close="handleConfirmClose"
    >
      <div class="ehr-dialog-inner">
        <div class="ehr-dialog-head">
          <h1 :id="confirmTitleId">确认清空本地学习数据？</h1>
          <button type="button" class="ehr-dialog-close" aria-label="关闭确认弹窗" @click="onCancelReset">
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <p class="ehr-dialog-desc">
          此操作不可恢复，将清除当前浏览器保存的全部本地学习状态：
        </p>

        <ul class="ehr-confirm-list">
          <li>章节学习进度（已标记 <span class="ehr-num">{{ studiedCount }}</span> 章）</li>
          <li>复习打卡记录（已完成 <span class="ehr-num">{{ reviewedCount }}</span> 次打卡）</li>
          <li>自测成绩记录（已保存 <span class="ehr-num">{{ quizCount }}</span> 章）</li>
          <li>错题本记录（当前共 <span class="ehr-num">{{ mistakeCount }}</span> 题）</li>
          <li>自定义考试日期设置</li>
          <li>阅读模式与做题模式偏好</li>
        </ul>

        <div class="ehr-confirm-actions">
          <button type="button" class="ehr-text-action" @click="doExport">
            先导出 JSON 备份
          </button>
          <div class="ehr-confirm-actions-end">
            <button
              type="button"
              autofocus
              class="ehr-btn-outline ehr-btn-compact"
              @click="onCancelReset"
            >
              取消
            </button>
            <button type="button" class="ehr-btn danger ehr-btn-compact" @click="onConfirmReset">
              确认清空
            </button>
          </div>
        </div>
      </div>
    </dialog>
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

.ehr-dialog-close {
  display: inline-grid;
  place-items: center;
  min-inline-size: 36px;
  min-block-size: 36px;
  border-radius: var(--ehr-r-sm);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.ehr-dialog-close:hover {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-dialog-desc {
  margin: 0 0 var(--ehr-s-3);
  font-size: 14px;
  line-height: 1.65;
  color: var(--ehr-ink-2);
}

.ehr-confirm-list {
  margin: 0 0 var(--ehr-s-5);
  padding-left: var(--ehr-s-5);
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-1);
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ehr-ink);
}

.ehr-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
}

.ehr-confirm-actions-end {
  display: flex;
  align-items: center;
  gap: var(--ehr-s-2);
  margin-left: auto;
}
</style>
