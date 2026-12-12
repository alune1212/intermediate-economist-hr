<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId } from 'vue'
import { today } from '../calendar'
import { cancelPendingDialogClose, closeModalDialog, openModalDialog, restoreOpenerFocus } from '../dialog'
import { exportState, importState, resetState, state, storageError } from '../store'
import { decodeState } from '../store-data'
import type { State } from '../study-state'

const confirmTitleId = useId()
const confirmDescId = useId()
const msg = ref('')
const isError = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const importButton = ref<HTMLButtonElement | null>(null)
const confirmDialogEl = ref<HTMLDialogElement | null>(null)
const openerEl = ref<HTMLElement | null>(null)
const backup = shallowRef<{ text: string; data: State } | null>(null)
let confirmArmed = false
let readId = 0

const counts = computed(() => {
  const data = backup.value?.data ?? state
  const chapters = Object.values(data.progress)
  return {
    studied: chapters.filter(rec => rec.status !== 'todo').length,
    reviewed: chapters.reduce((sum, rec) => sum + rec.reviews.filter(Boolean).length, 0),
    quiz: Object.keys(data.quiz).length,
    mistakes: Object.keys(data.mistakes).length,
    ratings: Object.keys(data.ratings ?? {}).length,
    revisit: Object.keys(data.revisit ?? {}).length,
    mocks: Object.keys(data.mocks ?? {}).length,
    weeks: Object.keys(data.weeks ?? {}).length
  }
})

function doExport() {
  const blob = new Blob([exportState()], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `economist-progress-${today()}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  isError.value = false
  msg.value = '已生成学习备份，请在下载列表中查看 JSON 文件。'
}

function triggerImport() {
  fileInput.value?.click()
}

async function previewImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  input.value = ''
  const request = ++readId
  try {
    const text = await file.text()
    if (request !== readId || !confirmDialogEl.value) return
    backup.value = { text, data: decodeState(text, true).data }
    openerEl.value = importButton.value
    await nextTick()
    if (request !== readId) return
    confirmArmed = true
    openModalDialog(confirmDialogEl.value)
  } catch {
    if (request !== readId) return
    isError.value = true
    msg.value = '无法读取这份备份，当前记录没有改动。请选用本站导出的完整 JSON 文件。'
  }
}

function openResetConfirm(e: Event) {
  const el = confirmDialogEl.value
  if (!el) return
  readId++
  backup.value = null
  openerEl.value =
    (e.currentTarget as HTMLElement | null) ??
    (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null)
  confirmArmed = true
  openModalDialog(el)
}

function onCancel() {
  confirmArmed = false
  closeModalDialog(confirmDialogEl.value, 'cancel')
}

async function onConfirm() {
  const el = confirmDialogEl.value
  if (!confirmArmed || !el || !el.open || el.hasAttribute('data-closing')) return
  confirmArmed = false
  cancelPendingDialogClose(el)
  const selected = backup.value
  const saving = selected ? importState(selected.text) : resetState()
  el.close('confirm')
  await saving
  isError.value = storageError.value
  if (selected) {
    msg.value = isError.value ? '本页已恢复备份，浏览器暂未保存。请保留备份文件。' : '已恢复备份中的学习记录与设置。'
  } else {
    msg.value = isError.value ? '本页已清空，浏览器未能完成清理，请重试。' : '已清空本地学习记录与设置。'
  }
}

function handleConfirmClose() {
  const el = confirmDialogEl.value
  if (!el || el.open) return
  confirmArmed = false
  backup.value = null
  el.returnValue = ''
  restoreOpenerFocus(openerEl.value)
}
</script>

<template>
  <section class="ehr-io" aria-label="本地学习进度备份与恢复">
    <div class="ehr-io-head">
      <strong>本地进度备份与恢复</strong>
      <span class="ehr-muted">学习记录只保存在这个浏览器里。升级后请刷新已打开的学习页。换设备或清理浏览器数据前，先导出 JSON 备份。</span>
    </div>

    <div class="ehr-quiz-actions">
      <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="doExport">
        导出 JSON
      </button>
      <button ref="importButton" type="button" class="ehr-btn-outline ehr-btn-compact" @click="triggerImport">
        导入 JSON
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="ehr-sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="previewImport"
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
      :aria-describedby="confirmDescId"
      @close="handleConfirmClose"
    >
      <div class="ehr-dialog-inner">
        <div class="ehr-dialog-head">
          <p :id="confirmTitleId" role="heading" aria-level="2" class="ehr-dialog-title">
            {{ backup ? '用备份替换当前记录？' : '清空本地学习数据？' }}
          </p>
          <button type="button" class="ehr-dialog-close" aria-label="关闭确认弹窗" @click="onCancel">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <p :id="confirmDescId" class="ehr-dialog-desc">
          {{ backup
            ? '导入下方备份会覆盖本地数据。只保存在本地的记录会丢失。'
            : '将删除这个浏览器里的全部学习记录与设置。清空后只能用备份恢复。' }}
        </p>

        <ul class="ehr-confirm-list">
          <li>章节学习进度（已标记 <span class="ehr-num">{{ counts.studied }}</span> 章）、书签与练习</li>
          <li>复习打卡记录（已完成 <span class="ehr-num">{{ counts.reviewed }}</span> 次打卡）</li>
          <li>自测成绩记录（已保存 <span class="ehr-num">{{ counts.quiz }}</span> 章）</li>
          <li>错题本记录（当前共 <span class="ehr-num">{{ counts.mistakes }}</span> 题），含错因</li>
          <li>速记卡自评 <span class="ehr-num">{{ counts.ratings }}</span> 张，待练小节 <span class="ehr-num">{{ counts.revisit }}</span> 节</li>
          <li>模考 <span class="ehr-num">{{ counts.mocks }}</span> 次，周复盘 <span class="ehr-num">{{ counts.weeks }}</span> 篇</li>
          <li>自定义考试日期设置、阅读模式与做题模式偏好</li>
        </ul>

        <div class="ehr-confirm-actions">
          <button type="button" class="ehr-text-action" @click="doExport">
            {{ backup ? '先备份当前记录' : '先导出 JSON 备份' }}
          </button>
          <div class="ehr-confirm-actions-end">
            <button
              type="button"
              autofocus
              class="ehr-btn-outline ehr-btn-compact"
              @click="onCancel"
            >
              取消
            </button>
            <button type="button" class="ehr-btn danger ehr-btn-compact" @click="onConfirm">
              {{ backup ? '确认替换' : '确认清空' }}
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
  padding: var(--ehr-s-5) 0 0;
  margin-top: var(--ehr-s-2);
  border-top: 1px solid var(--ehr-border);
}

.ehr-io-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--ehr-s-2) var(--ehr-s-3);
}

.ehr-io-head strong {
  font-size: var(--ehr-fs-base);
  color: var(--ehr-ink);
}

.ehr-io-msg {
  margin: 0 !important;
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  color: var(--ehr-ok);
}

.ehr-io-msg.error {
  color: var(--ehr-bad);
}

.ehr-dialog-desc {
  margin: 0 0 var(--ehr-s-3);
  font-size: var(--ehr-fs-sm);
  line-height: 1.65;
  color: var(--ehr-ink-2);
}

.ehr-confirm-list {
  margin: 0 0 var(--ehr-s-5);
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-1);
  font-size: var(--ehr-fs-sub);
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

@media (max-width: 420px) {
  .ehr-dialog-inner { padding: var(--ehr-s-4); }
  .ehr-dialog-head { margin-bottom: var(--ehr-s-2); }
  .ehr-dialog-head .ehr-dialog-title { font-size: var(--ehr-fs-lg); }
  .ehr-confirm-actions { gap: var(--ehr-s-2); }
  .ehr-confirm-actions .ehr-text-action { padding-inline: 0; }
  .ehr-confirm-actions .ehr-btn-compact { padding-inline: var(--ehr-s-2); }
}

@media (pointer: coarse) {
  .ehr-io button { min-block-size: 44px; }
}
</style>
