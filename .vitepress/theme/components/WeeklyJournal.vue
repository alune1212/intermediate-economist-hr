<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { subjects } from '../../data/chapters'
import { addDays, isCalendarDate } from '../calendar'
import { isValidWeek, mondayOf } from '../journal-data'
import { mockHistory, weeklyMocks, weekName, weekText } from '../journal'
import { setWeek, state, stateVersion, storageError } from '../store'
import { studyDate } from '../study-clock'
import type { WeeklyRecord } from '../study-state'
import JournalExport from './JournalExport.vue'
import StudyInsights from './StudyInsights.vue'

function blank(week: string) {
  return { week, hours: '', summary: '', difficulty: '', next: '' }
}

const draft = ref<WeeklyRecord | ReturnType<typeof blank>>(blank(''))
const original = ref('')
const week = computed(() => draft.value.week)
const saved = computed(() => state.weeks?.[week.value])
const dirty = computed(() => JSON.stringify(draft.value) !== original.value)
const history = computed(() => Object.values(state.weeks ?? {}).sort((a, b) => b.week.localeCompare(a.week)))
const mocks = computed(() => weeklyMocks(mockHistory(state.mocks), week.value))
const text = computed(() => isValidWeek(week.value, draft.value) ? weekText(draft.value, mocks.value) : '')
const error = ref('')
const status = ref('')
const plan = ref<HTMLTextAreaElement>()
const dateInput = ref<HTMLInputElement>()

function openWeek(monday: string) {
  const entry = state.weeks?.[monday]
  draft.value = entry ? { ...entry } : blank(monday)
  original.value = JSON.stringify(draft.value)
  status.value = ''
  error.value = ''
}

watch(studyDate, date => {
  if (date && !week.value) openWeek(mondayOf(date))
}, { immediate: true })
watch(stateVersion, () => openWeek(mondayOf(studyDate.value)))
watch(saved, () => {
  if (!dirty.value && original.value !== JSON.stringify(saved.value ?? blank(week.value))) openWeek(week.value)
})

function switchDate(date: string) {
  if (isCalendarDate(date) && date <= studyDate.value && date >= '0001-01-01') {
    const monday = mondayOf(date)
    if (monday !== week.value && (!dirty.value || window.confirm('放弃尚未保存的内容，切换到另一周吗？'))) {
      openWeek(monday)
      dateInput.value?.focus()
    }
  }
  if (dateInput.value) dateInput.value.value = week.value
}

function save() {
  if (original.value !== JSON.stringify(saved.value ?? blank(week.value))) {
    error.value = '这周的记录已在其他页面改动。请先复制手里的内容，再重新载入。'
    return
  }
  if (!isValidWeek(week.value, draft.value) || !setWeek(week.value, draft.value)) {
    error.value = '请填入学习时长。若这一周学了 0 小时，可以先写下周计划。'
    return
  }
  original.value = JSON.stringify(draft.value)
  status.value = '已保存这周的复盘。'
}

function remove() {
  if (!window.confirm(`删除 ${week.value} 这一周的复盘和未保存的修改吗？删除后无法撤销。`)) return
  setWeek(week.value, undefined)
  openWeek(week.value)
  status.value = '已删除这周的复盘。'
  dateInput.value?.focus()
}

function addTask(task: string) {
  const previous = draft.value.next.trimEnd()
  if (!previous.split('\n').includes(task)) {
    const updated = previous ? previous + '\n' + task : task
    if (updated.length > 1000) {
      error.value = '下周计划最多可写 1000 字，请删减后再加。'
    } else {
      error.value = ''
      draft.value.next = updated
      status.value = '已放入下周计划，记得保存周复盘。'
    }
  }
  nextTick(() => plan.value?.focus())
}
</script>

<template>
  <div v-if="week" class="ehr-journal">
    <form class="ehr-card" aria-label="学习周复盘" @submit.prevent="save" @input="status = ''; error = ''">
      <strong>{{ week }} 至 {{ addDays(week, 6) }}</strong>
      <div class="journal-grid">
        <label>选一周（点任意一天）
          <input ref="dateInput" type="date" min="0001-01-01" :max="studyDate" :value="week"
            @change="switchDate(($event.target as HTMLInputElement).value)">
        </label>
        <label>学习时长（小时，可填小数）
          <input v-model.number="draft.hours" type="number" inputmode="decimal" min="0" max="168" step="any" required>
        </label>
      </div>
      <div v-if="mocks.length" class="journal-prompt">
        <strong>这周做了 {{ mocks.length }} 套卷</strong>
        <div v-for="{ id, record, total } in mocks" :key="id">
          {{ record.date }}　{{ subjects[record.subject].short }}《{{ record.title }}》
          <span class="journal-score">得分 {{ total }} / 140，用时 {{ record.minutes }} 分钟</span>
        </div>
      </div>
      <label>本周完成了什么？哪些考点能讲清了？
        <textarea v-model="draft.summary" rows="2" maxlength="1000" placeholder="分别写下两科读过的章节、做过的题和收获。" />
      </label>
      <label>上次为什么错？这次如何判断？
        <textarea v-model="draft.difficulty" rows="3" maxlength="1000" placeholder="记下最容易漏看的一个条件，再用自己的话解释它为什么重要。" />
      </label>
      <label>下周练哪一题？
        <textarea ref="plan" v-model="draft.next" rows="3" maxlength="1000" placeholder="写下日期、题号和要验证的判断，也可以从下方加入练习。" />
      </label>
      <div class="journal-actions">
        <button type="submit" class="ehr-btn-primary">保存周复盘</button>
        <button v-if="dirty" type="button" class="ehr-text-action" @click="openWeek(week)">取消修改</button>
        <button v-if="saved" type="button" class="ehr-text-action" @click="remove">删除这周</button>
      </div>
      <div v-if="error" class="journal-error" role="alert">{{ error }}</div>
      <div v-else-if="status && !storageError" role="status">{{ status }}</div>
      <template v-if="text">
        <span class="ehr-muted">复制或导出当前填写的内容和这周的模考记录。{{ dirty ? '草稿尚未保存。' : '' }}</span>
        <JournalExport :text="text" :filename="weekName(week) + '.md'" label="周复盘" />
      </template>
    </form>

    <details v-if="history.length">
      <summary>已保存 {{ history.length }} 周复盘</summary>
      <div v-for="item in history" :key="item.week" class="journal-entry">
        <div class="journal-actions">
          <strong>{{ item.week }} 至 {{ addDays(item.week, 6) }} · {{ item.hours }} 小时</strong>
          <button type="button" class="ehr-text-action" @click="switchDate(item.week)">查看或修改</button>
        </div>
        <span>{{ item.summary || item.difficulty || item.next }}</span>
      </div>
    </details>
    <strong>从当前记录里挑一道题</strong>
    <span class="ehr-muted">以下内容随练习更新，切换复盘周时仍显示最新记录。点“加入下周计划”后再保存。</span>
    <StudyInsights planning @plan="addTask" />
  </div>
</template>
