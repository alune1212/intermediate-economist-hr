import { ref } from 'vue'

const FOCUS_STORAGE_KEY = 'ehr-focus-reading'

export const focusReading = ref(false)

export function syncFocusReadingClass(enabled: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement?.classList?.toggle('ehr-focus-reading', enabled)
}

export function initFocusReading() {
  if (typeof window === 'undefined') return
  try {
    focusReading.value = window.sessionStorage.getItem(FOCUS_STORAGE_KEY) === '1'
  } catch {
    focusReading.value = false
  }
}

export function setFocusReading(next: boolean) {
  focusReading.value = next
  if (typeof window !== 'undefined') {
    try {
      if (next) window.sessionStorage.setItem(FOCUS_STORAGE_KEY, '1')
      else window.sessionStorage.removeItem(FOCUS_STORAGE_KEY)
    } catch {
      // 无痕模式或禁用存储时仅保持当前会话内存态。
    }
  }
}

export function toggleFocusReading(): boolean {
  const next = !focusReading.value
  setFocusReading(next)
  return next
}
