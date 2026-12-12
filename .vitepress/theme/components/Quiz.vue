<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { withBase } from 'vitepress'
import { chapterLink, chapters, mergedRecommendedChapters, partLink, partOf, subjects } from '../../data/chapters'
import { nextReviewDate, selectNextMissionChapter, validBookmark } from '../study'
import { studyDate } from '../study-clock'
import { loadQuiz } from '../quiz'
import { flatten, fullScore, ORIGIN_LABEL, PARTIAL_OPTION_SCORE, type QuizFile, type Unit } from '../quiz-core'
import {
  createQuizRound,
  getRoundEarnedScore,
  getRoundTotalScore,
  selectOptionInRound,
  type GradedResult,
  type QuizRoundState
} from '../quiz-session'
import { getProgress, gradeQuizUnit, setQuizMode, setStatus, state, stateVersion, submitQuizPaper } from '../store'
import { DEFAULT_QUIZ_ROUND_MODE, isCompleted, STATUS_LABEL, type QuizRoundMode } from '../study-state'
import ManualTabs from './ManualTabs.vue'
import QuizExplanation from './QuizExplanation.vue'
import QuizOptions from './QuizOptions.vue'
import { formatAnswer, gradeVerdict } from './quiz-presentation'

// 保持原有公开 Props 签名不变：<Quiz id="hr-03" /> 或 <Quiz :units="[...]" mode="mistakes" />
const props = withDefaults(
  defineProps<{ id?: string; units?: Unit[]; mode?: QuizRoundMode }>(),
  { mode: DEFAULT_QUIZ_ROUND_MODE }
)

type ViewMode = 'step' | 'paper'

const uid = useId()
const loading = ref(true)
const loadFailed = ref(false)
let request: AbortController | undefined
const viewMode = computed<ViewMode>({
  get: () => state.quizMode === 'exam' ? 'paper' : 'step',
  set: (mode) => setQuizMode(mode === 'paper' ? 'exam' : 'instant')
})
const currentIndex = ref(0)
const reading = shallowRef<{ index: number; anchor: HTMLElement } | null>(null)
const decision = ref<'diagnostic' | 'scheduled' | null>(null)
const liveMessage = ref('')
const stepMaterialRef = ref<HTMLElement | null>(null)
const stepQuestionRef = ref<HTMLElement | null>(null)
const stepExplanationRef = ref<InstanceType<typeof QuizExplanation> | null>(null)
const summaryCardRef = ref<HTMLElement | null>(null)
const stepTab = {
  key: 'step' as const,
  label: '逐题闯关',
  id: `ehr-quiz-tab-${uid}-step`,
  panelId: `ehr-quiz-panel-${uid}-step`
}
const paperTab = {
  key: 'paper' as const,
  label: '整卷总览',
  id: `ehr-quiz-tab-${uid}-paper`,
  panelId: `ehr-quiz-panel-${uid}-paper`
}
const modeTabs = [stepTab, paperTab]

const round = reactive<QuizRoundState>(createQuizRound([], props.mode, props.id))

function resetRoundWith(units: Unit[]) {
  Object.assign(round, createQuizRound(units, props.mode, props.id))
  currentIndex.value = 0
  reading.value = null
  decision.value = null
  liveMessage.value = ''
}

// 每章采用固定的单选题顺序，避免不同章节开头反复出现同一答案规律。
// 仅交换单选题的位置，保留题号、选项下标、其他题型及案例小题顺序。
function chapterUnits(file: QuizFile) {
  const units = flatten(file)
  const singles = units.filter((u) => u.kind === 'single')
  let seed = 0
  for (const char of file.id) seed = Math.imul(seed, 31) + char.charCodeAt(0)
  for (let i = singles.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor((seed / 2 ** 32) * (i + 1))
    const temp = singles[i]
    singles[i] = singles[j]
    singles[j] = temp
  }
  let index = 0
  return units.map((u) => u.kind === 'single' ? singles[index++] : u)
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
      list = file ? chapterUnits(file) : []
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
  watch([() => props.id, () => props.units, () => props.mode, stateVersion], () => init(), { immediate: true })
})

const chapterMeta = computed(() =>
  props.mode === 'chapter' && props.id ? chapters.find((c) => c.id === props.id) ?? null : null
)

const catalogHref = computed(() => withBase(chapterMeta.value ? partLink(partOf(chapterMeta.value)) : '/'))

const subjectShort = computed(() =>
  chapterMeta.value ? subjects[chapterMeta.value.subject].short : '科目'
)

const progress = computed(() => chapterMeta.value && getProgress(chapterMeta.value.id))
const reviewDate = computed(() => progress.value && nextReviewDate(progress.value))

const nextChapter = computed(() => {
  const chapter = selectNextMissionChapter(getProgress, mergedRecommendedChapters().filter((c) => c.id !== props.id))
  if (!chapter) return null
  const rec = getProgress(chapter.id)
  const mark = rec.status === 'learning' && validBookmark(chapter, rec)
  const href = withBase(chapterLink(chapter)) + (mark ? `#section-${mark.section}` : '#first-question')
  return { chapter, href }
})

const totalScore = computed(() => getRoundTotalScore(round))
const earnedScore = computed(() => getRoundEarnedScore(round))
const scorePct = computed(() =>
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

const missed = computed(() => round.units.flatMap((unit, index) => {
  const grade = round.graded[unit.key]
  return grade && grade.status !== 'correct' ? [{ unit, index }] : []
}))

const nextMissed = computed(() => missed.value.find(({ index }) => index > currentIndex.value))

const nextUngradedIndex = computed(() => {
  for (let i = currentIndex.value + 1; i < round.units.length; i++) {
    if (!round.graded[round.units[i].key]) return i
  }
  for (let i = 0; i < currentIndex.value; i++) {
    if (!round.graded[round.units[i].key]) return i
  }
  return -1
})

function kindLabel(u: Unit): string {
  return u.kind === 'single' ? '单选' : u.kind === 'multi' ? '多选' : '案例·不定项'
}

function kindScoreTip(u: Unit): string {
  const full = `${fullScore(u)} 分`
  return u.kind === 'single' ? full : `${full}，少选每项 ${PARTIAL_OPTION_SCORE} 分`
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
    ? ` 本轮全部题目已完成，总分 ${earnedScore.value} / ${totalScore.value}（得分率 ${scorePct.value}%）。`
    : ''
  liveMessage.value = `第 ${currentIndex.value + 1} 题判分结果${blankNote}：${gradeVerdict(res)}，标准答案 ${formatAnswer(u)}。${removedNote}${doneNote}`
  nextTick(() => stepExplanationRef.value?.focus())
}

function revealStepQuestion() {
  const target = currentUnit.value?.material ? stepMaterialRef.value : stepQuestionRef.value
  revealQuizTarget(target ?? stepQuestionRef.value, 'start')
}

function goToStep(index: number) {
  reading.value = null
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
  reading.value = null
  currentIndex.value = idx
  if (viewMode.value === 'paper') {
    revealQuizTarget(document.getElementById(`ehr-paper-q-${uid}-${idx}`), 'start')
  } else {
    nextTick(revealStepQuestion)
  }
}

function readSection(index: number, section: number) {
  const target = document.getElementById(`section-${section}`)
  if (!target) {
    liveMessage.value = '找不到对应小节，请从正文精讲查阅。'
    return
  }
  reading.value = { index, anchor: target }
  revealQuizTarget(target, 'start')
}

function planReview(status: 'learning' | 'done' | 'diagnostic') {
  if (!chapterMeta.value || !progress.value || isCompleted(progress.value.status)) return
  decision.value = status === 'diagnostic' ? 'diagnostic' : 'scheduled'
  if (status !== 'diagnostic') setStatus(chapterMeta.value.id, status)
  nextTick(() => revealQuizTarget(summaryCardRef.value))
}

function onSubmitPaper() {
  const wasCompleted = round.roundCompleted
  const res = submitQuizPaper(round)
  if (!wasCompleted) {
    liveMessage.value = `整卷提交完成，本次判分 ${res.newlyGradedCount} 题，本轮总分 ${res.earned} / ${res.total}（得分率 ${scorePct.value}%）。`
  }
  nextTick(() => revealQuizTarget(summaryCardRef.value))
}

function onRestart() {
  resetRoundWith(round.units)
  liveMessage.value = '已重置，开始新一轮自测。'
  nextTick(() => onJumpSegment(0))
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
      <!-- 回读时，键盘焦点从小节锚点按一次 Tab 即可回到题目。 -->
      <Teleport v-if="reading" :to="reading.anchor">
        <button type="button" class="ehr-btn-primary ehr-return-question" @click="onJumpSegment(reading.index)">
          回到第 {{ reading.index + 1 }} 题
        </button>
      </Teleport>
      <!-- 顶部控制栏：模式切换 + 实时状态汇总 + 返回讲义/目录 -->
      <div class="ehr-quiz-header">
        <ManualTabs v-model="viewMode" :tabs="modeTabs" label="切换自测作答模式" />

        <div class="ehr-quiz-stats ehr-num" aria-label="本轮作答汇总">
          <span>共 {{ round.units.length }} 题（满分 {{ totalScore }} 分）</span>
          <span>已判 {{ gradedCount }}/{{ round.units.length }}</span>
          <span v-if="statusCounts.correct > 0" class="ehr-stat-ok">正确 {{ statusCounts.correct }}</span>
          <span v-if="statusCounts.partial > 0" class="ehr-stat-warn">少选 {{ statusCounts.partial }}</span>
          <span v-if="statusCounts.wrong > 0" class="ehr-stat-bad">错误 {{ statusCounts.wrong }}</span>
        </div>

        <div v-if="mode === 'chapter'" class="ehr-quiz-nav">
          <a href="#正文精讲" class="ehr-text-action">返回本章正文</a>
          <a :href="catalogHref" target="_blank" rel="noopener" class="ehr-text-action">查看{{ subjectShort }}目录<span class="ehr-sr-only">（新标签页）</span></a>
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
          @click="onJumpSegment(idx)"
        >
          <span class="ehr-sr-only">第 </span>
          <span>{{ idx + 1 }}</span>
          <span v-if="segmentGlyph(u)" class="ehr-seg-glyph" aria-hidden="true">{{ segmentGlyph(u) }}</span>
          <span class="ehr-sr-only"> 题（{{ kindLabel(u) }}），状态：{{ segmentStatusText(u, idx) }}</span>
        </button>
      </nav>

      <!-- 模式一：逐题闯关（默认） -->
      <div
        :id="stepTab.panelId"
        role="tabpanel"
        :aria-labelledby="stepTab.id"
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
                <span v-if="currentUnit.revision" class="ehr-tag small ghost">选项已更新</span>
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

            <QuizOptions
              :unit="currentUnit"
              :id-scope="`${uid}-step`"
              :picked="round.picked[currentUnit.key]"
              :graded="Boolean(currentGrade)"
              @select="onSelect(currentUnit, $event)"
            />
          </fieldset>

          <!-- 本题解析与得分反馈 -->
          <QuizExplanation
            v-if="currentGrade"
            :key="currentUnit.key"
            ref="stepExplanationRef"
            :unit="currentUnit"
            :grade="currentGrade"
            :same-chapter="mode === 'chapter' && currentUnit.chapter === id"
            role="region"
            :aria-label="`第 ${currentIndex + 1} 题判分与解析`"
            tabindex="-1"
            @review="readSection(currentIndex, $event)"
          />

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
            <button
              v-if="round.roundCompleted && nextMissed"
              type="button"
              class="ehr-text-action"
              @click="onJumpSegment(nextMissed.index)"
            >
              下一道失分题
            </button>
            <button
              v-if="round.roundCompleted && currentIndex < round.units.length - 1"
              type="button"
              class="ehr-text-action"
              @click="revealQuizTarget(summaryCardRef)"
            >
              查看本轮总结
            </button>
          </div>
        </div>
      </div>

      <!-- 模式二：整卷总览 -->
      <div
        :id="paperTab.panelId"
        role="tabpanel"
        :aria-labelledby="paperTab.id"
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
                  <span v-if="u.revision" class="ehr-tag small ghost">选项已更新</span>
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

              <QuizOptions
                :unit="u"
                :id-scope="`${uid}-paper`"
                :picked="round.picked[u.key]"
                :graded="Boolean(round.graded[u.key])"
                @select="onSelect(u, $event)"
              />
            </fieldset>

            <QuizExplanation
              v-if="round.graded[u.key]"
              :unit="u"
              :grade="round.graded[u.key]"
              :same-chapter="mode === 'chapter' && u.chapter === id"
              @review="readSection(idx, $event)"
            />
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
            <h3>{{ missed.length ? `有 ${missed.length} 题值得再看` : '这一轮全对了' }}</h3>
            <p class="ehr-muted">
              <template v-if="earnedScore < totalScore / 2">先挑一道失分题，回读讲义，再用自己的话说出判断依据。</template>
              <template v-else-if="missed.length && !statusCounts.wrong">这次只在少选上丢了分。对照漏选项，找出忽略的条件。</template>
              <template v-else-if="missed.length">逐题对照解析，看看哪个条件让你改了主意。</template>
              <template v-else>合上解析，试着说出最难那题的判断依据。</template>
            </p>
          </div>
          <div class="ehr-summary-score ehr-num">
            <strong>{{ earnedScore }}</strong>
            <span>/ {{ totalScore }} 分（得分率 {{ scorePct }}%）</span>
          </div>
        </div>

        <div class="ehr-summary-breakdown ehr-num">
          <span class="ehr-tag ok">正确 {{ statusCounts.correct }} 题</span>
          <span class="ehr-tag warn">少选 {{ statusCounts.partial }} 题</span>
          <span class="ehr-tag bad">错误 {{ statusCounts.wrong }} 题</span>
        </div>

        <div v-if="missed.length" class="ehr-summary-actions">
          <button type="button" class="ehr-btn-primary ehr-btn-compact ehr-check-loss" @click="onJumpSegment(missed[0].index)">
            回看第 {{ missed[0].index + 1 }} 题<span v-if="missed[0].unit.point"> · {{ missed[0].unit.point }}</span>
          </button>
          <a
            v-if="chapterMeta"
            :href="withBase(`/03-practice/mistakes/?chapter=${chapterMeta.id}`)"
            class="ehr-text-action"
            target="_blank" rel="noopener"
          >
            重做本章错题<span class="ehr-sr-only">（新标签页）</span>
          </a>
        </div>

        <template v-if="mode === 'chapter'">
          <div v-if="chapterMeta && progress" class="ehr-summary-plan">
            <p role="status">
              <template v-if="decision === 'diagnostic'">本轮仅作摸底，保留成绩和错题，学习进度不变。</template>
              <template v-else>
                <template v-if="progress.status !== 'todo'">本章{{ STATUS_LABEL[progress.status] }}。</template>
                <template v-if="reviewDate">{{ reviewDate <= studyDate ? '待复习' : '下次复习' }} {{ reviewDate }}。</template>
                <template v-else-if="progress.firstDate">本章间隔复习已全部完成。</template>
                <template v-else-if="progress.status === 'todo'">加入复习后，首页会在到期当天提醒你。</template>
              </template>
            </p>
            <div v-if="!isCompleted(progress.status)" class="ehr-summary-actions">
              <button
                v-if="progress.status === 'todo'"
                type="button"
                class="ehr-btn-outline ehr-btn-compact"
                @click="planReview('learning')"
              >
                加入复习
              </button>
              <button
                type="button"
                class="ehr-btn-compact"
                :class="missed.length ? 'ehr-btn-outline' : 'ehr-btn-primary'"
                @click="planReview('done')"
              >
                {{ progress.firstDate ? '标记一轮完成' : '标记一轮完成并安排复习' }}
              </button>
              <button v-if="!decision" type="button" class="ehr-text-action" @click="planReview('diagnostic')">
                仅作摸底
              </button>
            </div>
          </div>
          <div class="ehr-summary-actions">
            <button type="button" class="ehr-text-action" @click="onRestart">重新作答本轮</button>
            <a v-if="chapterMeta && nextChapter" :href="nextChapter.href" class="ehr-text-action ehr-next-chapter" target="_blank" rel="noopener">
              下一章 · {{ subjects[nextChapter.chapter.subject].short }} 第 {{ nextChapter.chapter.no }} 章 {{ nextChapter.chapter.title }}<span class="ehr-sr-only">（新标签页）</span>
            </a>
            <a v-else :href="catalogHref" class="ehr-text-action" target="_blank" rel="noopener">查看{{ subjectShort }}目录<span class="ehr-sr-only">（新标签页）</span></a>
          </div>
        </template>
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

.ehr-return-question {
  position: fixed;
  z-index: 10;
  inset-inline-end: var(--ehr-s-5);
  inset-block-end: calc(var(--ehr-s-5) + env(safe-area-inset-bottom));
}

.ehr-quiz-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  font-size: var(--ehr-fs-sub);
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

/* 顶部进度分段条（自适应均分网格，桌面 16 题精准排为 8+8 对称双行，杜绝末行孤项） */
.ehr-quiz-segments {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
  gap: var(--ehr-s-2);
}

@media (min-width: 40em) {
  .ehr-quiz-segments {
    grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  }
}

.ehr-seg-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-inline-size: 36px;
  min-block-size: 36px;
  padding: var(--ehr-s-1);
  border-radius: var(--ehr-r-sm);
  border: 1.5px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-caption);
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
  outline: 2px solid var(--ehr-brand);
  outline-offset: 1px;
}

.ehr-seg-glyph {
  font-size: var(--ehr-fs-xs);
}

@media (pointer: coarse) {
  .ehr-quiz-segments {
    grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
  }

  .ehr-seg-pill {
    min-inline-size: 44px;
    min-block-size: 44px;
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
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-sm);
}

.ehr-material-head {
  font-size: var(--ehr-fs-caption);
  font-weight: 700;
  color: var(--ehr-brand);
  margin-bottom: var(--ehr-s-2);
}

.ehr-material-body {
  margin: 0 !important;
  font-size: var(--ehr-fs-body-sm);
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
  font-size: var(--ehr-fs-sub);
  font-weight: 700;
  color: var(--ehr-brand);
}

.ehr-q-points {
  font-size: var(--ehr-fs-note);
  color: var(--ehr-ink-3);
}

.ehr-q-stem-text {
  font-size: var(--ehr-fs-md);
  font-weight: 600;
  line-height: 1.65;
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
  font-size: var(--ehr-fs-title);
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
  font-size: var(--ehr-fs-body-sm);
  font-weight: 600;
}

.ehr-summary-score strong {
  font-size: var(--ehr-fs-score);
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

.ehr-summary-plan {
  border-top: 1px solid var(--ehr-border-mission);
  padding-top: var(--ehr-s-3);
}

.ehr-summary-plan p {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: var(--ehr-fs-body-sm);
}

.ehr-summary-actions :is(.ehr-check-loss, .ehr-next-chapter, .ehr-btn-compact) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.ehr-check-loss {
  display: inline-block;
  text-align: start;
  line-height: 1.5;
}

@media (max-width: 640px) {
  .ehr-q-stage,
  .ehr-paper-item,
  .ehr-summary-card {
    padding: var(--ehr-s-4);
  }
}
</style>
