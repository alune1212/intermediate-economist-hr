<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { subjects } from '../../data/chapters'
import { isValidMock, mockLimits } from '../journal-data'
import { mockHistory, mockText } from '../journal'
import { setMock, state, stateVersion, storageError } from '../store'
import { studyDate } from '../study-clock'
import type { MockRecord } from '../study-state'
import JournalExport from './JournalExport.vue'

function blank(subject: MockRecord['subject']) {
  return { date: studyDate.value, subject, title: '', single: '', multi: '', cases: '', minutes: '', notes: '' }
}

const draft = ref<MockRecord | ReturnType<typeof blank>>(blank('econ'))
const editing = ref('')
const original = ref('')
const status = ref('')
const error = ref('')
const form = ref<HTMLFormElement>()
const history = computed(() => mockHistory(state.mocks))
const limits = computed(() => mockLimits[draft.value.subject])
const total = computed(() => {
  const { single, multi, cases } = draft.value
  if (typeof single !== 'number' || typeof multi !== 'number') return null
  if (!limits.value.cases) return single + multi
  return typeof cases === 'number' ? single + multi + cases : null
})

function reset() {
  draft.value = blank(draft.value.subject)
  original.value = ''
  editing.value = ''
  error.value = ''
  status.value = ''
}

watch(studyDate, day => {
  if (!draft.value.date) draft.value.date = day
}, { immediate: true })
watch(stateVersion, reset)

function edit(id: string, entry: MockRecord) {
  if (editing.value === id) return
  const current = JSON.stringify(draft.value)
  if (current !== (original.value || JSON.stringify(blank(draft.value.subject))) &&
      !window.confirm('放弃尚未保存的内容，改这份试卷吗？')) return
  reset()
  original.value = JSON.stringify(entry)
  editing.value = id
  draft.value = { ...entry }
  nextTick(() => form.value?.focus())
}

function save() {
  const id = editing.value || crypto.randomUUID?.() || `paper-${Date.now()}-${Math.random().toString(36).slice(2)}`
  if (editing.value && original.value !== JSON.stringify(state.mocks?.[id])) {
    error.value = '这份记录已在其他页面改动。请先留存手里的内容，再取消修改并重新打开。'
    return
  }
  const entry = {
    ...draft.value, title: draft.value.title.trim(), notes: draft.value.notes.trim(),
    cases: limits.value.cases ? draft.value.cases : 0
  }
  if (!isValidMock(id, entry) || !setMock(id, entry)) {
    error.value = '请填好试卷名称、各题型得分和用时，再保存。'
    return
  }
  reset()
  status.value = `已记录《${entry.title}》，可在下方查看失分和练习建议。`
}

function remove(id: string, entry: MockRecord) {
  if (!window.confirm(`删除 ${entry.date} 的《${entry.title}》吗？删除后无法撤销。`)) return
  if (editing.value === id) reset()
  setMock(id, undefined)
  status.value = '已删除这份模考记录。'
  nextTick(() => form.value?.focus())
}
</script>

<template>
  <div v-if="studyDate" class="ehr-journal">
    <form ref="form" tabindex="-1" class="ehr-card" :aria-label="editing ? '修改模考记录' : '新增模考记录'"
      @submit.prevent="save" @input="error = ''; status = ''">
      <div class="journal-grid">
        <label>考试日期
          <input v-model="draft.date" type="date" :max="studyDate" required>
        </label>
        <label>科目
          <select v-model="draft.subject">
            <option v-for="(subject, id) in subjects" :key="id" :value="id">{{ subject.short }}</option>
          </select>
        </label>
      </div>
      <label>试卷名称
        <input v-model="draft.title" type="text" maxlength="80" placeholder="例如，第一套模拟卷" required>
      </label>
      <div class="journal-grid journal-scores">
        <label>单选得分（满分 {{ limits.single }}）
          <input v-model.number="draft.single" type="number" inputmode="numeric" min="0" :max="limits.single" step="1" required>
        </label>
        <label>多选得分（满分 {{ limits.multi }}）
          <input v-model.number="draft.multi" type="number" inputmode="decimal" min="0" :max="limits.multi" step="0.5" required>
        </label>
        <label v-if="limits.cases">案例得分（满分 {{ limits.cases }}）
          <input v-model.number="draft.cases" type="number" inputmode="decimal" min="0" :max="limits.cases" step="0.5" required>
        </label>
        <label>用时（分钟）
          <input v-model.number="draft.minutes" type="number" inputmode="numeric" min="1" max="1440" required>
        </label>
      </div>
      <label>哪道题丢了分？下次先看哪个条件？（选填）
        <textarea v-model="draft.notes" maxlength="1000" rows="2" placeholder="记下题号、考点和判断依据。请勿填写个人信息。" />
      </label>
      <div class="journal-actions">
        <button type="submit" class="ehr-btn-primary">{{ editing ? '保存修改' : '保存模考记录' }}</button>
        <button v-if="editing" type="button" class="ehr-text-action" @click="reset">取消修改</button>
        <output v-if="total !== null">总分 {{ total }} / 140</output>
      </div>
      <span v-if="error" class="journal-error" role="alert">{{ error }}</span>
      <span v-else-if="status && !storageError" role="status">{{ status }}</span>
    </form>

    <template v-if="history.length">
      <div class="journal-actions">
        <strong>已记 {{ history.length }} 套卷</strong>
        <JournalExport :text="mockText(history)" :filename="'模考记录-' + studyDate + '.txt'" label="全部记录" />
      </div>
      <article v-for="{ id, record, total: points, detail, advice } in history" :key="id" class="journal-entry">
        <span class="ehr-muted">{{ record.date }} · {{ subjects[record.subject].short }}</span>
        <strong>{{ record.title }}</strong>
        <span>得分 {{ points }} / 140，用时 {{ record.minutes }} 分钟</span>
        <span>{{ detail }}</span>
        <span v-if="record.notes" style="white-space: pre-wrap">{{ record.notes }}</span>
        <span class="journal-prompt">{{ advice }}</span>
        <div class="journal-actions">
          <button type="button" class="ehr-text-action" :aria-label="'修改' + record.title" @click="edit(id, record)">修改</button>
          <button type="button" class="ehr-text-action" :aria-label="'删除' + record.title" @click="remove(id, record)">删除</button>
        </div>
      </article>
    </template>
    <span v-else class="ehr-muted">这里还没有模考记录。录入一套卷后，可以看到得分率最低的题型和下次练习建议。</span>
  </div>
</template>
