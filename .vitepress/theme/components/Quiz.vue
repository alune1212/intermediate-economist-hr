<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { withBase } from 'vitepress'
import { chapters, partOf, subjects } from '../../data/chapters'
import { loadQuiz } from '../quiz'
import { flatten, ORIGIN_LABEL, type Unit } from '../quiz-core'
import {
  createQuizRound,
  getRoundEarnedScore,
  getRoundTotalScore,
  selectOptionInRound,
  type GradedResult,
  type QuizRoundState
} from '../quiz-session'
import { gradeQuizUnit, loadState, setQuizMode, state, stateVersion, submitQuizPaper } from '../store'
import { DEFAULT_QUIZ_ROUND_MODE, type QuizRoundMode } from '../study-state'

// 保持原有公开 Props 签名不变：<Quiz id="hr-03" /> 或 <Quiz :units="[...]" mode="mistakes" />
const props = withDefaults(
  defineProps<{ id?: string; units?: Unit[]; mode?: QuizRoundMode }>(),
  { mode: DEFAULT_QUIZ_ROUND_MODE }
)

type ViewMode = 'step' | 'paper'

const uid = useId()
const letters = 'ABCDE'
const loading = ref(true)
const loadFailed = ref(false)
let request: AbortController | undefined
const viewMode = computed<ViewMode>(() => state.quizMode === 'exam' ? 'paper' : 'step')
const focusedMode = ref<ViewMode>(viewMode.value)
const currentIndex = ref(0)
const liveMessage = ref('')
const stepMaterialRef = ref<HTMLElement | null>(null)
const stepQuestionRef = ref<HTMLElement | null>(null)
const stepExplanationRef = ref<HTMLElement | null>(null)
const summaryCardRef = ref<HTMLElement | null>(null)
const modeTabRefs = ref<Record<ViewMode, HTMLButtonElement | null>>({
  step: null,
  paper: null
})

const modeTabs: { key: ViewMode; label: string }[] = [
  { key: 'step', label: '逐题闯关' },
  { key: 'paper', label: '整卷总览' }
]

const round = reactive<QuizRoundState>(createQuizRound([], props.mode, props.id))

function resetRoundWith(units: Unit[]) {
  const fresh = createQuizRound(units, props.mode, props.id)
  round.units = fresh.units
  round.mode = fresh.mode
  round.chapterId = fresh.chapterId
  round.picked = fresh.picked
  round.graded = fresh.graded
  round.recordedKeys = fresh.recordedKeys
  round.roundSaved = fresh.roundSaved
  round.roundCompleted = fresh.roundCompleted
  round.quizSaveCount = fresh.quizSaveCount
  currentIndex.value = 0
  liveMessage.value = ''
}

async function init(cache: RequestCache = 'default') {
  request?.abort()
  const controller = new AbortController()
  request = controller
  loading.value = true
  if (cache !== 'reload') loadFailed.value = false
  try {
    let list = props.units ?? []
    if (!props.units && props.id) {
      const file = await loadQuiz(props.id, cache, controller.signal)
      if (controller.signal.aborted) return
      list = file ? flatten(file) : []
    }
    resetRoundWith(list)
    loadFailed.value = false
  } catch {
    if (!controller.signal.aborted) loadFailed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

onBeforeUnmount(() => request?.abort())
onMounted(() => {
  loadState()
  watch([() => props.id, () => props.units, () => props.mode, stateVersion], () => init(), { immediate: true })
})

watch(viewMode, (mode) => {
  focusedMode.value = mode
})

const chapterMeta = computed(() =>
  props.mode === 'chapter' && props.id ? chapters.find((c) => c.id === props.id) ?? null : null
)

const catalogHref = computed(() => {
  if (!chapterMeta.value) return withBase('/')
  const s = subjects[chapterMeta.value.subject]
  const p = partOf(chapterMeta.value)
  return withBase(`/${s.dir}/#part-${p.key}`)
})

const subjectShort = computed(() =>
  chapterMeta.value ? subjects[chapterMeta.value.subject].short : '科目'
)

const totalScore = computed(() => getRoundTotalScore(round))
const earnedScore = computed(() => getRoundEarnedScore(round))
const accuracyPct = computed(() =>
  totalScore.value > 0 ? Math.round((earnedScore.value / totalScore.value) * 100) : 0
)

const gradedCount = computed(() => Object.keys(round.graded).length)
const answeredCount = computed(
  () => round.units.filter((u) => (round.picked[u.key] ?? []).length > 0).length
)

const statusCounts = computed(() => {
  let correct = 0
  let partial = 0
  let wrong = 0
  for (const u of round.units) {
    const g = round.graded[u.key]
    if (!g) continue
    if (g.status === 'correct') correct++
    else if (g.status === 'partial') partial++
    else wrong++
  }
  return { correct, partial, wrong, pending: round.units.length - gradedCount.value }
})

const currentUnit = computed<Unit | null>(() => round.units[currentIndex.value] ?? null)
const currentGrade = computed<GradedResult | null>(() =>
  currentUnit.value ? round.graded[currentUnit.value.key] ?? null : null
)

const nextUngradedIndex = computed(() => {
  for (let i = currentIndex.value + 1; i < round.units.length; i++) {
    if (!round.graded[round.units[i].key]) return i
  }
  for (let i = 0; i < currentIndex.value; i++) {
    if (!round.graded[round.units[i].key]) return i
  }
  return -1
})

function isGraded(key: string): boolean {
  return Boolean(round.graded[key])
}

function isPicked(key: string, optIndex: number): boolean {
  return (round.picked[key] ?? []).includes(optIndex)
}

function kindLabel(u: Unit): string {
  return u.kind === 'single' ? '单选' : u.kind === 'multi' ? '多选' : '案例·不定项'
}

function kindScoreTip(u: Unit): string {
  return u.kind === 'single' ? '1 分' : '2 分，少选每项 0.5 分'
}

function formatAnswer(u: Unit): string {
  return u.answer.map((a) => letters[a]).join('')
}

function gradeVerdict(g: GradedResult): string {
  if (g.status === 'correct') return `正确，得 ${g.score} 分`
  if (g.status === 'partial') return `少选，得 ${g.score} 分（满分 ${g.full} 分）`
  return `错误，得 0 分（满分 ${g.full} 分）`
}

function segmentStatusText(u: Unit, idx: number): string {
  const g = round.graded[u.key]
  if (g) {
    if (g.status === 'correct') return '正确'
    if (g.status === 'partial') return '少选'
    return '错误'
  }
  if (viewMode.value === 'step' && idx === currentIndex.value) return '当前'
  return '未判'
}

function segmentGlyph(u: Unit): string {
  const g = round.graded[u.key]
  if (!g) return ''
  if (g.status === 'correct') return '✓'
  if (g.status === 'partial') return '½'
  return '✕'
}

function segmentClass(u: Unit, idx: number) {
  const g = round.graded[u.key]
  return {
    current: viewMode.value === 'step' && idx === currentIndex.value,
    correct: g?.status === 'correct',
    partial: g?.status === 'partial',
    wrong: g?.status === 'wrong',
    pending: !g
  }
}

function optClass(u: Unit, i: number) {
  const sel = isPicked(u.key, i)
  const g = round.graded[u.key]
  if (!g) return { selected: sel, locked: false }
  const right = u.answer.includes(i)
  return {
    selected: sel,
    locked: true,
    right,
    wrong: sel && !right,
    missed: !sel && right
  }
}

function showMaterialInPaper(idx: number): boolean {
  const u = round.units[idx]
  return Boolean(u?.material && (idx === 0 || round.units[idx - 1].caseId !== u.caseId))
}

function onSelect(u: Unit, optIndex: number) {
  selectOptionInRound(round, u, optIndex)
}

function revealQuizTarget(target: HTMLElement | null, block: ScrollLogicalPosition = 'nearest') {
  if (!target) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.focus({ preventScroll: true })
  target.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block })
}

function onCheckCurrent() {
  const u = currentUnit.value
  if (!u) return
  const pickedLen = (round.picked[u.key] ?? []).length
  const res = gradeQuizUnit(round, u.key)
  if (!res) return
  const blankNote = pickedLen === 0 ? '（未选择选项）' : ''
  const removedNote = res.removedFromMistakes ? ' 已连续 2 次答对，已从错题本移出。' : ''
  const doneNote = round.roundCompleted
    ? ` 本轮全部题目已完成，总分 ${earnedScore.value} / ${totalScore.value}（${accuracyPct.value}%）。`
    : ''
  liveMessage.value = `第 ${currentIndex.value + 1} 题判分结果${blankNote}：${gradeVerdict(res)}，标准答案 ${formatAnswer(u)}。${removedNote}${doneNote}`
  nextTick(() => stepExplanationRef.value?.focus())
}

function revealStepQuestion() {
  const target = currentUnit.value?.material ? stepMaterialRef.value : stepQuestionRef.value
  revealQuizTarget(target ?? stepQuestionRef.value, 'start')
}

function goToStep(index: number) {
  currentIndex.value = index
  nextTick(revealStepQuestion)
}

function onNextStep() {
  if (currentIndex.value < round.units.length - 1) {
    goToStep(currentIndex.value + 1)
  } else if (nextUngradedIndex.value >= 0) {
    goToStep(nextUngradedIndex.value)
  } else if (round.roundCompleted) {
    revealQuizTarget(summaryCardRef.value)
  }
}

function onPrevStep() {
  if (currentIndex.value > 0) goToStep(currentIndex.value - 1)
}

function onJumpSegment(idx: number) {
  currentIndex.value = idx
  if (viewMode.value === 'paper') {
    revealQuizTarget(document.getElementById(`ehr-paper-q-${uid}-${idx}`), 'start')
  } else {
    nextTick(revealStepQuestion)
  }
}

function onSubmitPaper() {
  const wasCompleted = round.roundCompleted
  const res = submitQuizPaper(round)
  if (!wasCompleted) {
    liveMessage.value = `整卷提交完成，本次判分 ${res.newlyGradedCount} 题，本轮总分 ${res.earned} / ${res.total}（正确率 ${accuracyPct.value}%）。`
  }
  nextTick(() => revealQuizTarget(summaryCardRef.value))
}

function onRestart() {
  resetRoundWith(round.units)
  liveMessage.value = '已重置，开始新一轮自测。'
}

// 选项卡手动激活模式（现代 Web Tabs 指南 + Spec 键盘要求）
function setModeTabRef(key: ViewMode, el: unknown) {
  modeTabRefs.value[key] = el as HTMLButtonElement | null
}

function activateViewMode(mode: ViewMode) {
  setQuizMode(mode === 'paper' ? 'exam' : 'instant')
  focusedMode.value = mode
}

function focusModeTabByIndex(nextIdx: number) {
  const target = modeTabs[(nextIdx + modeTabs.length) % modeTabs.length]
  focusedMode.value = target.key
  modeTabRefs.value[target.key]?.focus()
}

function onModeTabKeydown(e: KeyboardEvent, idx: number, key: ViewMode) {
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    focusModeTabByIndex(idx + 1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    focusModeTabByIndex(idx - 1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    focusModeTabByIndex(0)
  } else if (e.key === 'End') {
    e.preventDefault()
    focusModeTabByIndex(modeTabs.length - 1)
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    activateViewMode(key)
  }
}

function onModeTablistFocusout(e: FocusEvent) {
  const listEl = e.currentTarget as HTMLElement | null
  const nextTarget = e.relatedTarget as Node | null
  if (listEl && (!nextTarget || !listEl.contains(nextTarget))) {
    focusedMode.value = viewMode.value
  }
}
</script>

<template>
  <section class="ehr-quiz" aria-label="随堂自测练习区">
    <p class="ehr-sr-only" role="status" aria-live="polite" aria-atomic="true">{{ liveMessage }}</p>

    <div v-if="loadFailed">
      <p v-if="!loading" role="alert">本章题库加载失败，请联网后重试。</p>
      <p v-else role="status">正在重新加载题库…</p>
      <button type="button" class="ehr-btn-primary ehr-btn-compact" :disabled="loading" @click="init('reload')">重试加载</button>
    </div>
    <p v-else-if="loading" class="ehr-muted">题目加载中…</p>
    <p v-else-if="!round.units.length" class="ehr-muted">
      {{ mode === 'mistakes' ? '当前筛选范围内暂无错题。' : '本章自测题尚未添加。' }}
    </p>

    <template v-else>
      <!-- 顶部控制栏：模式切换 + 实时状态汇总 + 返回讲义/目录 -->
      <div class="ehr-quiz-header">
        <div
          class="ehr-tablist"
          role="tablist"
          aria-label="切换自测作答模式"
          @focusout="onModeTablistFocusout"
        >
          <button
            v-for="(tab, idx) in modeTabs"
            :key="tab.key"
            :id="`ehr-quiz-tab-${uid}-${tab.key}`"
            :ref="(el) => setModeTabRef(tab.key, el)"
            type="button"
            role="tab"
            class="ehr-tab"
            :aria-selected="viewMode === tab.key"
            :aria-controls="`ehr-quiz-panel-${uid}-${tab.key}`"
            :tabindex="focusedMode === tab.key ? 0 : -1"
            @click="activateViewMode(tab.key)"
            @keydown="onModeTabKeydown($event, idx, tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="ehr-quiz-stats ehr-num" aria-label="本轮作答汇总">
          <span>共 {{ round.units.length }} 题（满分 {{ totalScore }} 分）</span>
          <span>已判 {{ gradedCount }}/{{ round.units.length }}</span>
          <span v-if="statusCounts.correct > 0" class="ehr-stat-ok">正确 {{ statusCounts.correct }}</span>
          <span v-if="statusCounts.partial > 0" class="ehr-stat-warn">少选 {{ statusCounts.partial }}</span>
          <span v-if="statusCounts.wrong > 0" class="ehr-stat-bad">错误 {{ statusCounts.wrong }}</span>
        </div>

        <div v-if="mode === 'chapter'" class="ehr-quiz-nav">
          <a href="#正文精讲" class="ehr-text-action">返回本章正文</a>
          <a :href="catalogHref" class="ehr-text-action">返回{{ subjectShort }}目录</a>
        </div>
      </div>

      <!-- 顶部进度分段条（颜色 + 符号 + 文字状态标签双重区隔） -->
      <nav class="ehr-quiz-segments" aria-label="题目进度分段导航">
        <button
          v-for="(u, idx) in round.units"
          :key="u.key"
          type="button"
          class="ehr-seg-pill ehr-num"
          :class="segmentClass(u, idx)"
          :aria-current="viewMode === 'step' && idx === currentIndex ? 'step' : undefined"
          :aria-label="`第 ${idx + 1} 题（${kindLabel(u)}），状态：${segmentStatusText(u, idx)}`"
          @click="onJumpSegment(idx)"
        >
          <span>{{ idx + 1 }}</span>
          <span v-if="segmentGlyph(u)" class="ehr-seg-glyph" aria-hidden="true">{{ segmentGlyph(u) }}</span>
          <span class="ehr-sr-only">{{ segmentStatusText(u, idx) }}</span>
        </button>
      </nav>

      <!-- 模式一：逐题闯关（默认） -->
      <div
        :id="`ehr-quiz-panel-${uid}-step`"
        role="tabpanel"
        :aria-labelledby="`ehr-quiz-tab-${uid}-step`"
        :hidden="viewMode !== 'step'"
        class="ehr-quiz-panel"
      >
        <div v-if="currentUnit" class="ehr-q-stage">
          <div
            v-if="currentUnit.material"
            ref="stepMaterialRef"
            class="ehr-material"
            tabindex="-1"
            role="region"
            :aria-label="`第 ${currentIndex + 1} 题案例材料`"
          >
            <div class="ehr-material-head">案例材料</div>
            <p class="ehr-material-body">{{ currentUnit.material }}</p>
          </div>

          <fieldset class="ehr-q-fieldset">
            <legend ref="stepQuestionRef" class="ehr-q-legend" tabindex="-1">
              <span class="ehr-q-badges">
                <span class="ehr-q-no ehr-num">第 {{ currentIndex + 1 }} / {{ round.units.length }} 题</span>
                <span class="ehr-tag small">{{ kindLabel(currentUnit) }}</span>
                <span class="ehr-q-points ehr-num">{{ kindScoreTip(currentUnit) }}</span>
                <span v-if="currentUnit.origin && !currentGrade" class="ehr-tag small" :class="currentUnit.origin === 'past-exam-adapted' ? 'exam-origin' : 'ghost'">
                  {{ ORIGIN_LABEL[currentUnit.origin] }}
                </span>
                <span v-if="currentGrade" class="ehr-tag small" :class="currentGrade.status === 'correct' ? 'ok' : currentGrade.status === 'partial' ? 'warn' : 'bad'">
                  {{ currentGrade.status === 'correct' ? '正确' : currentGrade.status === 'partial' ? '少选' : '错误' }}
                </span>
              </span>
              <span class="ehr-q-stem-text">{{ currentUnit.stem }}</span>
            </legend>

            <div class="ehr-opt-list">
              <div
                v-for="(opt, i) in currentUnit.options"
                :key="i"
                class="ehr-opt-item"
                :class="optClass(currentUnit, i)"
              >
                <input
                  :id="`ehr-opt-${uid}-step-${currentUnit.key}-${i}`"
                  :type="currentUnit.kind === 'single' ? 'radio' : 'checkbox'"
                  :name="`ehr-name-${uid}-step-${currentUnit.key}`"
                  class="ehr-opt-input"
                  :checked="isPicked(currentUnit.key, i)"
                  :disabled="isGraded(currentUnit.key)"
                  @change="onSelect(currentUnit, i)"
                />
                <label :for="`ehr-opt-${uid}-step-${currentUnit.key}-${i}`" class="ehr-opt-label">
                  <span class="ehr-opt-letter">{{ letters[i] }}</span>
                  <span class="ehr-opt-text">{{ opt }}</span>
                </label>
              </div>
            </div>
          </fieldset>

          <!-- 本题解析与得分反馈 -->
          <div
            v-if="currentGrade"
            ref="stepExplanationRef"
            class="ehr-explain"
            :class="[currentGrade.status]"
            role="region"
            :aria-label="`第 ${currentIndex + 1} 题判分与解析`"
            tabindex="-1"
          >
            <div class="ehr-explain-head ehr-num">
              <strong>{{ gradeVerdict(currentGrade) }}</strong>
              <span>标准答案：{{ formatAnswer(currentUnit) }}</span>
              <span v-if="currentUnit.point" class="ehr-explain-point">考点：{{ currentUnit.point }}</span>
              <span v-if="currentUnit.origin" class="ehr-tag small" :class="currentUnit.origin === 'past-exam-adapted' ? 'exam-origin' : 'ghost'">
                {{ ORIGIN_LABEL[currentUnit.origin] }}
              </span>
            </div>
            <p v-if="currentGrade.removedFromMistakes" class="ehr-explain-removed">
              已连续 2 次答对本题，已自动从错题本移出（本轮解析仍保留供复盘）。
            </p>
            <p class="ehr-explain-body">{{ currentUnit.explain }}</p>
            <p v-if="currentUnit.basis" class="ehr-explain-basis">
              <strong>依据：</strong>{{ currentUnit.basis }}
            </p>
          </div>

          <!-- 逐题闯关操作栏 -->
          <div class="ehr-step-actions">
            <button
              type="button"
              class="ehr-btn-outline ehr-btn-compact"
              :disabled="currentIndex === 0"
              @click="onPrevStep"
            >
              上一题
            </button>

            <button
              v-if="!currentGrade"
              type="button"
              class="ehr-btn-primary ehr-btn-compact"
              @click="onCheckCurrent"
            >
              检查答案
            </button>
            <button
              v-else-if="currentIndex < round.units.length - 1 || nextUngradedIndex >= 0"
              type="button"
              class="ehr-btn-primary ehr-btn-compact"
              @click="onNextStep"
            >
              {{ currentIndex < round.units.length - 1 ? '下一题' : `跳至未判第 ${nextUngradedIndex + 1} 题` }}
            </button>
            <button
              v-else
              type="button"
              class="ehr-btn-outline ehr-btn-compact"
              @click="onNextStep"
            >
              查看本轮总结
            </button>

            <button
              v-if="!currentGrade && currentIndex < round.units.length - 1"
              type="button"
              class="ehr-text-action"
              @click="onNextStep"
            >
              先跳过本题
            </button>
          </div>
        </div>
      </div>

      <!-- 模式二：整卷总览 -->
      <div
        :id="`ehr-quiz-panel-${uid}-paper`"
        role="tabpanel"
        :aria-labelledby="`ehr-quiz-tab-${uid}-paper`"
        :hidden="viewMode !== 'paper'"
        class="ehr-quiz-panel"
      >
        <div class="ehr-paper-list">
          <div
            v-for="(u, idx) in round.units"
            :id="`ehr-paper-q-${uid}-${idx}`"
            :key="u.key"
            class="ehr-paper-item"
            tabindex="-1"
          >
            <div v-if="showMaterialInPaper(idx)" class="ehr-material">
              <div class="ehr-material-head">案例材料</div>
              <p class="ehr-material-body">{{ u.material }}</p>
            </div>

            <fieldset class="ehr-q-fieldset">
              <legend class="ehr-q-legend">
                <span class="ehr-q-badges">
                  <span class="ehr-q-no ehr-num">第 {{ idx + 1 }} 题</span>
                  <span class="ehr-tag small">{{ kindLabel(u) }}</span>
                  <span class="ehr-q-points ehr-num">{{ kindScoreTip(u) }}</span>
                  <span v-if="u.origin && !round.graded[u.key]" class="ehr-tag small" :class="u.origin === 'past-exam-adapted' ? 'exam-origin' : 'ghost'">
                    {{ ORIGIN_LABEL[u.origin] }}
                  </span>
                  <span
                    v-if="round.graded[u.key]"
                    class="ehr-tag small"
                    :class="round.graded[u.key].status === 'correct' ? 'ok' : round.graded[u.key].status === 'partial' ? 'warn' : 'bad'"
                  >
                    {{ round.graded[u.key].status === 'correct' ? '已判：正确' : round.graded[u.key].status === 'partial' ? '已判：少选' : '已判：错误' }}
                  </span>
                </span>
                <span class="ehr-q-stem-text">{{ u.stem }}</span>
              </legend>

              <div class="ehr-opt-list">
                <div
                  v-for="(opt, i) in u.options"
                  :key="i"
                  class="ehr-opt-item"
                  :class="optClass(u, i)"
                >
                  <input
                    :id="`ehr-opt-${uid}-paper-${u.key}-${i}`"
                    :type="u.kind === 'single' ? 'radio' : 'checkbox'"
                    :name="`ehr-name-${uid}-paper-${u.key}`"
                    class="ehr-opt-input"
                    :checked="isPicked(u.key, i)"
                    :disabled="isGraded(u.key)"
                    @change="onSelect(u, i)"
                  />
                  <label :for="`ehr-opt-${uid}-paper-${u.key}-${i}`" class="ehr-opt-label">
                    <span class="ehr-opt-letter">{{ letters[i] }}</span>
                    <span class="ehr-opt-text">{{ opt }}</span>
                  </label>
                </div>
              </div>
            </fieldset>

            <div
              v-if="round.graded[u.key]"
              class="ehr-explain"
              :class="[round.graded[u.key].status]"
            >
              <div class="ehr-explain-head ehr-num">
                <strong>{{ gradeVerdict(round.graded[u.key]) }}</strong>
                <span>标准答案：{{ formatAnswer(u) }}</span>
                <span v-if="u.point" class="ehr-explain-point">考点：{{ u.point }}</span>
                <span v-if="u.origin" class="ehr-tag small" :class="u.origin === 'past-exam-adapted' ? 'exam-origin' : 'ghost'">
                  {{ ORIGIN_LABEL[u.origin] }}
                </span>
              </div>
              <p v-if="round.graded[u.key].removedFromMistakes" class="ehr-explain-removed">
                已连续 2 次答对本题，已自动从错题本移出（本轮解析仍保留供复盘）。
              </p>
              <p class="ehr-explain-body">{{ u.explain }}</p>
              <p v-if="u.basis" class="ehr-explain-basis">
                <strong>依据：</strong>{{ u.basis }}
              </p>
            </div>
          </div>
        </div>

        <div v-if="!round.roundCompleted" class="ehr-paper-submit-bar">
          <button type="button" class="ehr-btn-primary" @click="onSubmitPaper">
            提交整卷并查看解析
          </button>
          <span class="ehr-muted ehr-num">
            当前已选 {{ answeredCount }} / {{ round.units.length }} 题（未判题留空按 0 分计入错题，已判 {{ gradedCount }} 题不重复记分）
          </span>
        </div>
      </div>

      <!-- 本轮总结卡片（逐题全部检查完或整卷交卷后共享展示） -->
      <section
        v-if="round.roundCompleted"
        ref="summaryCardRef"
        class="ehr-summary-card"
        tabindex="-1"
        aria-label="本轮自测总结"
      >
        <div class="ehr-summary-head">
          <div>
            <h3>本轮自测已完成</h3>
            <p class="ehr-muted">
              <template v-if="mode === 'chapter'">
                本轮成绩已更新至本章最近得分与历史最佳分，未满分的题目已自动收录进错题本。
              </template>
              <template v-else>
                本轮错题重做已完成。连续 2 次满分的题目已自动移出错题本，本轮所有解析仍可随时回看。
              </template>
            </p>
          </div>
          <div class="ehr-summary-score ehr-num">
            <strong>{{ earnedScore }}</strong>
            <span>/ {{ totalScore }} 分（{{ accuracyPct }}%）</span>
          </div>
        </div>

        <div class="ehr-summary-breakdown ehr-num">
          <span class="ehr-tag ok">正确 {{ statusCounts.correct }} 题</span>
          <span class="ehr-tag warn">少选 {{ statusCounts.partial }} 题</span>
          <span class="ehr-tag bad">错误 {{ statusCounts.wrong }} 题</span>
        </div>

        <div v-if="mode === 'chapter'" class="ehr-summary-actions">
          <button type="button" class="ehr-btn-primary ehr-btn-compact" @click="onRestart">
            重新作答本轮
          </button>
          <a href="#正文精讲" class="ehr-btn-outline ehr-btn-compact">
            返回本章正文
          </a>
          <a :href="catalogHref" class="ehr-btn-outline ehr-btn-compact">
            返回{{ subjectShort }}目录
          </a>
        </div>
        <div v-else-if="$slots['summary-actions']" class="ehr-summary-actions">
          <slot name="summary-actions" />
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.ehr-quiz {
  margin: var(--ehr-s-5) 0 var(--ehr-s-6);
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-4);
}

.ehr-quiz-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-4);
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
}

.ehr-quiz-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-stat-ok {
  color: var(--ehr-ok);
}

.ehr-stat-warn {
  color: var(--ehr-warn);
}

.ehr-stat-bad {
  color: var(--ehr-bad);
}

.ehr-quiz-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-1);
}

/* 顶部进度分段条 */
.ehr-quiz-segments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
}

.ehr-seg-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ehr-s-1);
  min-inline-size: 36px;
  min-block-size: 36px;
  padding: var(--ehr-s-1) var(--ehr-s-2);
  border-radius: var(--ehr-r-sm);
  border: 1.5px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.ehr-seg-pill:hover {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
}

.ehr-seg-pill.current {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand);
}

.ehr-seg-pill.correct {
  background-color: var(--ehr-ok-soft);
  border-color: var(--ehr-ok);
  color: var(--ehr-ok);
}

.ehr-seg-pill.partial {
  background-color: var(--ehr-warn-soft);
  border-color: var(--ehr-warn);
  color: var(--ehr-warn);
}

.ehr-seg-pill.wrong {
  background-color: var(--ehr-bad-soft);
  border-color: var(--ehr-bad-border);
  color: var(--ehr-bad);
}

.ehr-seg-pill.current.correct,
.ehr-seg-pill.current.partial,
.ehr-seg-pill.current.wrong {
  box-shadow: 0 0 0 2px var(--ehr-brand);
}

.ehr-seg-glyph {
  font-size: 12px;
}

@media (pointer: coarse) {
  .ehr-seg-pill {
    min-inline-size: 38px;
    min-block-size: 38px;
  }
}

.ehr-quiz-panel[hidden] {
  display: none;
}

.ehr-quiz [tabindex="-1"],
.ehr-q-stage {
  scroll-margin-top: var(--ehr-sticky-offset);
}

.ehr-quiz [tabindex="-1"]:focus-visible {
  outline: 2.5px solid var(--ehr-brand);
  outline-offset: 2px;
}

.ehr-q-stage,
.ehr-paper-item {
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-lg);
  padding: var(--ehr-s-6);
}

.ehr-paper-list {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-5);
}

.ehr-material {
  padding: var(--ehr-s-4) var(--ehr-s-5);
  margin-bottom: var(--ehr-s-5);
  background-color: var(--ehr-surface-subtle);
  border-radius: var(--ehr-r-sm);
}

.ehr-material-head {
  font-size: 13px;
  font-weight: 700;
  color: var(--ehr-brand);
  margin-bottom: var(--ehr-s-2);
}

.ehr-material-body {
  margin: 0 !important;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--ehr-ink);
}

.ehr-q-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.ehr-q-legend {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-2);
  width: 100%;
  margin-bottom: var(--ehr-s-4);
  padding: 0;
}

.ehr-q-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-q-no {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ehr-brand);
}

.ehr-q-points {
  font-size: 12.5px;
  color: var(--ehr-ink-3);
}

.ehr-q-stem-text {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.65;
  color: var(--ehr-ink);
}

.ehr-opt-list {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
}

.ehr-opt-item {
  display: flex;
  align-items: flex-start;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-3) var(--ehr-s-4);
  border: 1.5px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
  background-color: var(--ehr-surface);
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.ehr-opt-item:not(.locked):hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-surface-hover);
}

.ehr-opt-item.selected:not(.locked) {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-opt-item.right {
  border-color: var(--ehr-ok-border);
  background-color: var(--ehr-ok-soft);
}

.ehr-opt-item.wrong {
  border-color: var(--ehr-bad-border);
  background-color: var(--ehr-bad-soft);
}

.ehr-opt-item.missed {
  border-style: dashed;
  border-color: var(--ehr-ok);
  background-color: var(--ehr-ok-soft);
}

.ehr-opt-input {
  width: 18px;
  height: 18px;
  margin-top: var(--ehr-s-1);
  flex-shrink: 0;
  cursor: pointer;
}

.ehr-opt-input:disabled {
  cursor: default;
}

.ehr-opt-label {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: var(--ehr-s-2);
  font-size: 15px;
  line-height: 1.6;
  color: var(--ehr-ink);
  cursor: pointer;
}

.ehr-opt-item.locked .ehr-opt-label {
  cursor: default;
}

.ehr-opt-letter {
  font-weight: 700;
  color: var(--ehr-brand);
  min-width: 18px;
}

.ehr-explain {
  margin-top: var(--ehr-s-5);
  padding: var(--ehr-s-4) var(--ehr-s-5);
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-bad-border);
  background-color: var(--ehr-bad-soft);
}

.ehr-explain.correct {
  border-color: var(--ehr-ok-border);
  background-color: var(--ehr-ok-soft);
}

.ehr-explain.partial {
  border-color: var(--ehr-warn-border);
  background-color: var(--ehr-warn-soft);
}

.ehr-explain-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  margin-bottom: var(--ehr-s-2);
  font-size: 14px;
  color: var(--ehr-ink);
}

.ehr-explain-point {
  color: var(--ehr-ink-2);
  font-size: 13.5px;
}

.ehr-explain-removed {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ehr-ok);
}

.ehr-explain-body {
  margin: 0 !important;
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--ehr-ink);
}

.ehr-step-actions {
  margin-top: var(--ehr-s-5);
  padding-top: var(--ehr-s-4);
  border-top: 1px solid var(--ehr-border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
}

.ehr-paper-submit-bar {
  margin-top: var(--ehr-s-5);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
}

.ehr-summary-card {
  background-color: var(--ehr-surface-mission);
  border: 1px solid var(--ehr-border-mission);
  border-radius: var(--ehr-r-lg);
  padding: var(--ehr-s-6);
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-4);
}

.ehr-summary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ehr-s-4);
}

.ehr-summary-head h3 {
  margin: 0 0 var(--ehr-s-1) !important;
  font-size: 19px;
  color: var(--ehr-ink);
}

.ehr-summary-head p {
  margin: 0 !important;
}

.ehr-summary-score {
  display: inline-flex;
  align-items: baseline;
  gap: var(--ehr-s-1);
  color: var(--ehr-ink-2);
  font-size: 14.5px;
  font-weight: 600;
}

.ehr-summary-score strong {
  font-size: 32px;
  line-height: 1.1;
  color: var(--ehr-brand);
}

.ehr-summary-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
}

.ehr-summary-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
}

@media (max-width: 640px) {
  .ehr-q-stage,
  .ehr-paper-item,
  .ehr-summary-card {
    padding: var(--ehr-s-4);
  }
}
</style>
