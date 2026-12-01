<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DEFAULT_EXAM_DATE } from '../../data/plan'
import { state } from '../store'
import {
  attachLightDismissFallback,
  closeModalDialog,
  examDateDialogBus,
  openModalDialog,
  restoreOpenerFocus
} from '../dialog'

const defaultExamDate = DEFAULT_EXAM_DATE
const dialogEl = ref<HTMLDialogElement | null>(null)
const draftDate = ref(DEFAULT_EXAM_DATE)
const errorText = ref('')
let detachFallback: (() => void) | null = null
let dialogArmed = false

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false
  const [y, m, d] = val.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

function openDialog() {
  const el = dialogEl.value
  if (!el) return
  draftDate.value = state.examDate || DEFAULT_EXAM_DATE
  errorText.value = ''
  dialogArmed = true
  openModalDialog(el)
}

function onCancel() {
  dialogArmed = false
  closeModalDialog(dialogEl.value, 'cancel')
}

function onSave() {
  const el = dialogEl.value
  if (!dialogArmed || !el || !el.open || el.hasAttribute('data-closing')) return
  if (!isValidIsoDate(draftDate.value)) {
    errorText.value = '请选择有效的目标考试日期。'
    return
  }
  dialogArmed = false
  errorText.value = ''
  state.examDate = draftDate.value === DEFAULT_EXAM_DATE ? undefined : draftDate.value
  closeModalDialog(el, 'save')
}

function onResetDefault() {
  const el = dialogEl.value
  if (!dialogArmed || !el || !el.open || el.hasAttribute('data-closing')) return
  dialogArmed = false
  draftDate.value = DEFAULT_EXAM_DATE
  errorText.value = ''
  state.examDate = undefined
  closeModalDialog(el, 'reset')
}

function handleNativeClose() {
  const el = dialogEl.value
  if (!el || el.open) return
  dialogArmed = false
  // 按现代 <dialog> 最佳实践：读取或关闭后立即清空 returnValue，且若弹窗已被同步重开则忽略旧关闭事件
  el.returnValue = ''
  draftDate.value = state.examDate || DEFAULT_EXAM_DATE
  errorText.value = ''
  restoreOpenerFocus(examDateDialogBus.opener)
}

watch(
  () => examDateDialogBus.openTick,
  (tick) => {
    if (tick > 0) openDialog()
  }
)

onMounted(() => {
  const el = dialogEl.value
  if (!el) return
  detachFallback = attachLightDismissFallback(el, () => closeModalDialog(el, 'cancel'))
})

onBeforeUnmount(() => {
  detachFallback?.()
  detachFallback = null
})
</script>

<template>
  <dialog
    ref="dialogEl"
    class="ehr-dialog compact"
    closedby="any"
    aria-labelledby="ehr-exam-date-title"
    @keydown.esc.stop
    @close="handleNativeClose"
  >
    <div class="ehr-dialog-inner">
      <div class="ehr-dialog-head">
        <h1 id="ehr-exam-date-title">调整目标考试日期</h1>
        <button type="button" class="ehr-dialog-close" aria-label="关闭弹窗" @click="onCancel">
          <span aria-hidden="true">×</span>
        </button>
      </div>

      <p class="ehr-dialog-desc">
        保存后会同步更新顶栏、首页倒计时和目标日期文案，并保存在当前浏览器本地。默认暂估日期为
        <span class="ehr-num">{{ defaultExamDate }}</span>。
      </p>

      <form class="ehr-date-form" @submit.prevent="onSave">
        <div class="ehr-field">
          <label for="ehr-exam-date-input">目标考试日期</label>
          <input
            id="ehr-exam-date-input"
            v-model="draftDate"
            type="date"
            required
            autofocus
            class="ehr-date-input ehr-num"
          />
          <p v-if="errorText" class="ehr-field-error" role="alert">{{ errorText }}</p>
        </div>

        <div class="ehr-dialog-actions">
          <button
            v-if="state.examDate"
            type="button"
            class="ehr-text-action"
            @click="onResetDefault"
          >
            恢复默认暂估日期
          </button>
          <div class="ehr-dialog-actions-end">
            <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="onCancel">取消</button>
            <button type="submit" class="ehr-btn-primary ehr-btn-compact">保存日期</button>
          </div>
        </div>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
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
  margin: 0 0 var(--ehr-s-5);
  font-size: 14px;
  line-height: 1.65;
  color: var(--ehr-ink-2);
}

.ehr-date-form {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-5);
}

.ehr-field {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-2);
}

.ehr-field label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ehr-ink);
}

.ehr-date-input {
  width: 100%;
  min-height: 44px;
  padding: var(--ehr-s-2) var(--ehr-s-3);
  border: 1.5px solid var(--ehr-border-strong);
  border-radius: var(--ehr-r-sm);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink);
  font-size: 15px;
}

.ehr-field-error {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ehr-bad);
}

.ehr-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
}

.ehr-dialog-actions-end {
  display: flex;
  align-items: center;
  gap: var(--ehr-s-2);
  margin-left: auto;
}
</style>
