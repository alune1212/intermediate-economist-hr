import { computed, ref } from 'vue'
import { today } from './calendar.ts'
import { state } from './store.ts'
import { calcDaysLeft } from './study.ts'

const now = ref<number | null>(null)
export const studyDate = computed(() => now.value === null ? '' : today(new Date(now.value)))
export const daysToExam = computed(() => now.value === null ? null : calcDaysLeft(state.examDate, now.value))

export function refreshStudyClock() {
  now.value = Date.now()
  return now.value
}

/** 由站点布局启动；休眠期间错过的午夜在重新激活时补算。 */
export function startStudyClock(): () => void {
  let timer: number
  function refresh() {
    const date = new Date(refreshStudyClock())
    const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
    window.clearTimeout(timer)
    timer = window.setTimeout(refresh, midnight.getTime() - date.getTime())
  }
  refresh()
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', refresh)
  return () => {
    window.clearTimeout(timer)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', refresh)
    now.value = null
  }
}
