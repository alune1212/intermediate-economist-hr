// 学习记录与偏好保存在当前浏览器，同源标签页共享一份存档。
import { effectScope, reactive, readonly, ref, watch } from 'vue'
import { DEFAULT_EXAM_DATE } from '../data/plan.ts'
import { addDays, isCalendarDate, today } from './calendar.ts'
import { isValidMock, isValidWeek } from './journal-data.ts'
import { gradeSingleUnit, submitPaperRound, type QuizRoundState } from './quiz-session.ts'
import {
  APP_ID, decodeState, mergeState, recordEvidence, same,
  validChapter, validReason, validSection, validStudyKey
} from './store-data.ts'
import {
  CARD_LEVELS, DEFAULT_STATUS, EVIDENCE_KEYS, EVIDENCE_RESULTS, emptyProgress, emptyState,
  type CardRating, type EvidenceKey, type EvidenceRec, type MockRecord, type WeeklyRecord,
  type ProgressRec, type QuizDisplayMode, type ReadingMode, type State, type Status
} from './study-state.ts'

const KEY = 'ehr:v2'
const LEGACY_KEY = 'ehr:v1'

const current = reactive<State>(emptyState())
const version = ref(0)
const failed = ref(false)

export const state = readonly(current)
/** 整份导入或重置（含其他标签页）时递增，供视图结束旧轮次。 */
export const stateVersion = readonly(version)
export const storageError = readonly(failed)

let listening = false
let initialized = false
let baseline = emptyState()
let generation = ''
let replacement = ''
let resetRequested = false

function readStorage() {
  const raw = localStorage.getItem(KEY) ?? null
  if (raw !== null) return { ...decodeState(raw), migrate: false }
  const legacy = localStorage.getItem(LEGACY_KEY) ?? null
  if (legacy !== null) return { ...decodeState(legacy), clearLegacy: false, migrate: true }
  return { data: emptyState(), generation: '', clearLegacy: false, migrate: false }
}

function show(data: State) {
  // 基线不得与响应式状态共享记录，否则修改后无法比较差异。
  if (!same(current, data)) Object.assign(current, JSON.parse(JSON.stringify(data)), { examDate: data.examDate })
}

function accept(data: State, nextGeneration: string) {
  if (initialized && generation !== nextGeneration) version.value++
  generation = nextGeneration
  initialized = true
  baseline = data
  show(data)
}

function commit() {
  const local: State = JSON.parse(JSON.stringify(current))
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
  failed.value = false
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
      try {
        const tx = db.transaction('lock', 'readwrite')
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onabort = () => { db.close(); reject(tx.error) }
        tx.objectStore('lock').get(0).onsuccess = () => {
          try {
            task()
          } catch (error) {
            reject(error)
            tx.abort()
          }
        }
      } catch (error) {
        db.close()
        reject(error)
      }
    }
  })
}

function save() {
  return withStorageLock(commit).catch(() => { failed.value = true })
}

export function retryStorage() {
  if (replacement) return save()
  try {
    const disk = readStorage()
    if ((initialized && disk.generation !== generation) || same(current, baseline)) {
      accept(disk.data, disk.generation)
      failed.value = false
      if (disk.migrate || disk.clearLegacy) return save()
    } else {
      save()
    }
  } catch {
    failed.value = true
  }
}

/** 由站点 Layout 挂载时启动标签页的存档读写。 */
export function loadState() {
  if (typeof window === 'undefined') return
  if (listening) {
    if (failed.value) retryStorage()
    return
  }
  listening = true
  retryStorage()
  effectScope(true).run(() => {
    watch(current, () => {
      if (replacement || !same(current, baseline)) save()
    }, { deep: true })
  })
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === null) retryStorage()
  })
  window.addEventListener('focus', retryStorage)
}

function progressRecord(id: string): ProgressRec {
  return current.progress[id] ?? emptyProgress()
}

export function getProgress(id: string): Readonly<ProgressRec> {
  return readonly(progressRecord(id))
}

export function setStatus(id: string, status: Status) {
  const rec = { ...progressRecord(id), status }
  if (status !== DEFAULT_STATUS && !rec.firstDate) rec.firstDate = today()
  current.progress[id] = rec
}

export function saveSection(id: string, section: number) {
  if (!validSection(id, section)) return
  const rec = progressRecord(id)
  const studied = new Set(rec.studied)
  studied.add(section)
  current.progress[id] = {
    ...rec,
    status: rec.status === DEFAULT_STATUS ? 'learning' : rec.status,
    firstDate: rec.firstDate ?? today(),
    bookmark: { section, at: Date.now() },
    studied: [...studied].sort((a, b) => a - b)
  }
}

export function addEvidence(id: string, key: EvidenceKey, result: EvidenceRec['result']) {
  if (!validChapter(id) || !EVIDENCE_KEYS.includes(key) || !EVIDENCE_RESULTS.includes(result)) return
  const rec = progressRecord(id)
  const entry = recordEvidence(rec.evidence?.[key], { at: today(), result })
  current.progress[id] = { ...rec, evidence: { ...rec.evidence, [key]: entry } }
}

export function rateCard(key: string, level: CardRating['level']) {
  if (!validStudyKey(key) || !CARD_LEVELS.includes(level)) return
  current.ratings ??= {}
  current.ratings[key] = { at: today(), level }
}

export function setRevisit(id: string, section: number, enabled: boolean) {
  const key = `${id}:${section}`
  if (enabled && !validSection(id, section)) return
  current.revisit ??= {}
  if (enabled) current.revisit[key] = addDays(today(), 1)
  else delete current.revisit[key]
}

export function setMistakeReason(key: string, reason: string) {
  if (!Object.hasOwn(current.mistakes, key)) return
  if (reason === '') delete current.mistakes[key].reason
  else if (validReason(reason)) current.mistakes[key].reason = reason
}

export function setMock(id: string, entry: MockRecord | undefined): boolean {
  if (entry !== undefined && !isValidMock(id, entry)) return false
  current.mocks ??= {}
  if (entry === undefined) delete current.mocks[id]
  else current.mocks[id] = { ...entry }
  return true
}

export function setWeek(week: string, entry: WeeklyRecord | undefined): boolean {
  if (entry !== undefined && !isValidWeek(week, entry)) return false
  current.weeks ??= {}
  if (entry === undefined) delete current.weeks[week]
  else current.weeks[week] = { ...entry }
  return true
}

export function toggleReview(id: string, i: number) {
  const rec = progressRecord(id)
  const reviews = [...rec.reviews]
  reviews[i] = !reviews[i]
  current.progress[id] = { ...rec, reviews, firstDate: rec.firstDate ?? today() }
}

export function setReadingMode(mode: ReadingMode) {
  current.readingMode = mode
}

export function setQuizMode(mode: QuizDisplayMode) {
  current.quizMode = mode
}

export function setExamDate(date?: string): boolean {
  if (date !== undefined && !isCalendarDate(date)) return false
  current.examDate = date === DEFAULT_EXAM_DATE ? undefined : date
  return true
}

export function removeMistake(key: string) {
  delete current.mistakes[key]
}

export function gradeQuizUnit(round: QuizRoundState, unitKey: string) {
  return gradeSingleUnit(round, unitKey, current, today())
}

export function submitQuizPaper(round: QuizRoundState) {
  return submitPaperRound(round, current, today())
}

export function exportState(): string {
  return JSON.stringify({ app: APP_ID, version: 1, exportedAt: new Date().toISOString(), ...current }, null, 2)
}

function replaceState(data: State, clearLegacy = false) {
  resetRequested = clearLegacy
  // 令旧标签页的待写数据失效，避免清空或恢复备份后被旧进度重新填入。
  replacement = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  version.value++
  show(data)
  if (listening) return save()
}

export function importState(text: string) {
  return replaceState(decodeState(text, true).data)
}

export function resetState() {
  return replaceState(emptyState(), true)
}
