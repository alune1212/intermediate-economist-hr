// 浏览器本地存储的学习状态（进度、复习打卡、错题、自测成绩、考试日期、阅读与做题模式）
import { effectScope, reactive, ref, watch } from 'vue'
import { today } from './calendar.ts'
import { APP_ID, decodeState, mergeState, same } from './store-data.ts'
import {
  emptyProgress, emptyState, type ProgressRec, type QuizDisplayMode, type ReadingMode, type State, type Status
} from './study-state.ts'

const KEY = 'ehr:v2'
const LEGACY_KEY = 'ehr:v1'

export const state = reactive<State>(emptyState())

/** 整份导入或重置（含其他标签页）时递增，供视图结束旧轮次。 */
export const stateVersion = ref(0)
export const storageError = ref(false)

let listening = false
let initialized = false
let baseline = emptyState()
let generation = ''
let replacement = ''
let resetRequested = false

function readStorage() {
  const current = localStorage.getItem(KEY) ?? null
  if (current !== null) return { ...decodeState(current), migrate: false }
  const legacy = localStorage.getItem(LEGACY_KEY) ?? null
  if (legacy !== null) return { ...decodeState(legacy), clearLegacy: false, migrate: true }
  return { data: emptyState(), generation: '', clearLegacy: false, migrate: false }
}

function show(data: State) {
  // 基线不得与响应式状态共享记录，否则直接修改成绩或复习数组时找不到差异。
  if (!same(state, data)) Object.assign(state, JSON.parse(JSON.stringify(data)), { examDate: data.examDate })
}

function accept(data: State, nextGeneration: string) {
  if (initialized && generation !== nextGeneration) stateVersion.value++
  generation = nextGeneration
  initialized = true
  baseline = data
  show(data)
}

function commit() {
  const local: State = JSON.parse(JSON.stringify(state))
  if (replacement) {
    // 先持久化清空意图；若删除旧键时中断，刷新后也能完成清理。
    const clearLegacy = resetRequested
    localStorage.setItem(KEY, JSON.stringify({ ...local, generation: replacement, ...(clearLegacy && { clearLegacy }) }))
    generation = replacement
    replacement = ''
    resetRequested = false
    accept(local, generation)
    if (clearLegacy) {
      localStorage.removeItem(LEGACY_KEY)
      localStorage.setItem(KEY, JSON.stringify({ ...local, generation }))
    }
  } else {
    const disk = readStorage()
    const latest = initialized && generation !== disk.generation
      ? disk.data
      : mergeState(baseline, local, disk.data)
    if (disk.clearLegacy) localStorage.removeItem(LEGACY_KEY)
    if (disk.migrate || disk.clearLegacy || !same(latest, disk.data)) {
      localStorage.setItem(KEY, JSON.stringify({ ...latest, generation: disk.generation }))
    }
    accept(latest, disk.generation)
  }
  storageError.value = false
}

// 非安全来源没有 Web Locks；同一对象仓库的 IndexedDB 读写事务也由浏览器跨标签串行调度。
async function withStorageLock(task: () => void): Promise<void> {
  if (window.navigator?.locks) return window.navigator.locks.request(KEY, task)
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('ehr-storage-lock', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('lock')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('lock', 'readwrite')
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = () => { db.close(); reject(tx.error) }
      tx.objectStore('lock').get(0).onsuccess = () => {
        try { task() } catch (error) { tx.abort(); reject(error) }
      }
    }
  })
}

function save() {
  return withStorageLock(commit).catch(() => { storageError.value = true })
}

export function retryStorage() {
  if (replacement) return save()
  try {
    const disk = readStorage()
    if ((initialized && disk.generation !== generation) || same(state, baseline)) {
      accept(disk.data, disk.generation)
      storageError.value = false
      if (disk.migrate || disk.clearLegacy) return save()
    } else {
      save()
    }
  } catch {
    storageError.value = true
  }
}

/** 只在客户端 onMounted 中调用 */
export function loadState() {
  if (typeof window === 'undefined') return
  if (listening) {
    if (storageError.value) retryStorage()
    return
  }
  listening = true
  retryStorage()
  effectScope(true).run(() => {
    watch(state, () => {
      if (replacement || !same(state, baseline)) save()
    }, { deep: true })
  })
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) retryStorage()
  })
  window.addEventListener('focus', retryStorage)
}

export function getProgress(id: string): ProgressRec {
  return state.progress[id] ?? emptyProgress()
}

export function setStatus(id: string, status: Status) {
  const rec = { ...getProgress(id), status }
  if (status !== 'todo' && !rec.firstDate) rec.firstDate = today()
  state.progress[id] = rec
}

export function toggleReview(id: string, i: number) {
  const rec = getProgress(id)
  const reviews = [...rec.reviews]
  reviews[i] = !reviews[i]
  state.progress[id] = { ...rec, reviews, firstDate: rec.firstDate ?? today() }
}

export function setReadingMode(mode: ReadingMode) {
  state.readingMode = mode
}

export function setQuizMode(mode: QuizDisplayMode) {
  state.quizMode = mode
}

export function exportState(): string {
  return JSON.stringify({ app: APP_ID, version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2)
}

function replaceState(data: State, clearLegacy = false) {
  resetRequested = clearLegacy
  // 令旧标签页的待写数据失效，避免清空或恢复备份后被旧进度重新填入。
  replacement = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  stateVersion.value++
  show(data)
  if (listening) return save()
}

export function importState(text: string) {
  return replaceState(decodeState(text, true).data)
}

export function resetState() {
  return replaceState(emptyState(), true)
}
