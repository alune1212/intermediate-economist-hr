<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { loadQuiz, flatten, scoreUnit, fullScore, ORIGIN_LABEL, type Unit } from '../quiz'
import { state, loadState, setQuizMode, today } from '../store'
import SourceBadge from './SourceBadge.vue'

// 两种用法：<Quiz id="hr-03" /> 渲染章节自测；<Quiz :units="[...]" mode="mistakes" /> 用于错题本
const props = withDefaults(defineProps<{ id?: string; units?: Unit[]; mode?: 'chapter' | 'mistakes' }>(), { mode: 'chapter' })

const list = ref<Unit[]>([])
const loading = ref(true)
const mounted = ref(false)
const picked = reactive<Record<string, number[]>>({})
const checked = reactive<Record<string, boolean>>({})
const recorded = reactive<Record<string, boolean>>({})
const submitted = ref(false)
const letters = 'ABCDE'

async function init() {
  loading.value = true
  if (props.units) list.value = props.units
  else if (props.id) {
    const f = await loadQuiz(props.id)
    list.value = f ? flatten(f) : []
  }
  reset()
  loading.value = false
}

onMounted(() => {
  loadState()
  mounted.value = true
  init()
})
watch(() => [props.id, props.units], init)

const activeMode = computed(() => (mounted.value ? state.quizMode : 'instant'))

function reset() {
  for (const k of Object.keys(picked)) delete picked[k]
  for (const k of Object.keys(checked)) delete checked[k]
  for (const k of Object.keys(recorded)) delete recorded[k]
  submitted.value = false
}

function isRevealed(u: Unit) {
  return submitted.value || (activeMode.value === 'instant' && !!checked[u.key])
}

function unitScore(u: Unit) {
  return scoreUnit(u, picked[u.key] ?? [])
}

function recordUnitOutcome(u: Unit) {
  if (recorded[u.key]) return
  recorded[u.key] = true
  const d = today()
  const ok = unitScore(u) === fullScore(u)
  const m = state.mistakes[u.key]
  if (!ok) {
    state.mistakes[u.key] = { chapter: u.chapter, addedAt: m?.addedAt ?? d, wrong: (m?.wrong ?? 0) + 1, streak: 0 }
  } else if (m) {
    if (props.mode === 'mistakes' && m.streak + 1 >= 2) delete state.mistakes[u.key]
    else state.mistakes[u.key] = { ...m, streak: m.streak + 1 }
  }
}

function saveChapterScore() {
  if (props.mode === 'chapter' && props.id) {
    const d = today()
    const prev = state.quiz[props.id]
    state.quiz[props.id] = { best: Math.max(prev?.best ?? 0, score.value), total: total.value, last: score.value, at: d }
  }
}

function checkOne(u: Unit) {
  if (!(picked[u.key]?.length)) return
  checked[u.key] = true
  recordUnitOutcome(u)
  if (list.value.length > 0 && list.value.every((item) => checked[item.key])) {
    submitted.value = true
    saveChapterScore()
  }
}

function toggle(u: Unit, i: number) {
  if (isRevealed(u)) return
  const cur = picked[u.key] ?? []
  if (u.kind === 'single') {
    picked[u.key] = [i]
    if (activeMode.value === 'instant') checkOne(u)
  } else {
    picked[u.key] = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()
  }
}

const total = computed(() => list.value.reduce((s, u) => s + fullScore(u), 0))
const score = computed(() => list.value.reduce((s, u) => s + scoreUnit(u, picked[u.key] ?? []), 0))
const answeredCount = computed(() => list.value.filter((u) => (picked[u.key] ?? []).length).length)
const checkedCount = computed(() => list.value.filter((u) => isRevealed(u)).length)

function submit() {
  submitted.value = true
  for (const u of list.value) {
    recordUnitOutcome(u)
  }
  saveChapterScore()
}

function optClass(u: Unit, i: number) {
  const sel = (picked[u.key] ?? []).includes(i)
  if (!isRevealed(u)) return { selected: sel }
  const right = u.answer.includes(i)
  return { selected: sel, right, wrong: sel && !right, missed: !sel && right }
}

function kindLabel(u: Unit) {
  return u.kind === 'single' ? '单选' : u.kind === 'multi' ? '多选' : '案例·不定项'
}

function showMaterial(idx: number) {
  const u = list.value[idx]
  return u.material && (idx === 0 || list.value[idx - 1].caseId !== u.caseId)
}
</script>

<template>
  <div class="ehr-quiz">
    <p v-if="loading" class="ehr-muted">题目加载中…</p>
    <p v-else-if="!list.length" class="ehr-muted">{{ mode === 'mistakes' ? '错题本是空的，继续保持！' : '本章自测题尚未添加。' }}</p>
    <template v-else>
      <div class="ehr-quiz-bar">
        <span>
          共 {{ list.length }} 题 · 满分 {{ total }} 分 · 已作答 {{ answeredCount }}
          <template v-if="activeMode === 'instant' && !submitted && checkedCount"> · 已核对 {{ checkedCount }}</template>
        </span>
        <div class="ehr-quiz-mode-wrap">
          <div class="ehr-seg">
            <button type="button" class="ehr-seg-btn" :class="{ active: activeMode === 'instant' }" @click="setQuizMode('instant')">
              逐题即时看解析
            </button>
            <button type="button" class="ehr-seg-btn" :class="{ active: activeMode === 'exam' }" @click="setQuizMode('exam')">
              整卷交卷计分
            </button>
          </div>
          <span v-if="submitted" class="ehr-score">得分 {{ score }} / {{ total }}（{{ Math.round((score / total) * 100) }}%）</span>
        </div>
      </div>

      <div v-for="(u, idx) in list" :key="u.key" class="ehr-q">
        <div v-if="showMaterial(idx)" class="ehr-material"><strong>案例材料：</strong>{{ u.material }}</div>
        <div class="ehr-q-stem">
          <span class="ehr-q-no">{{ idx + 1 }}</span>
          <span class="ehr-tag small">{{ kindLabel(u) }}</span>
          <span v-if="u.origin" class="ehr-tag small" :class="u.origin === 'past-exam-adapted' ? 'exam-origin' : 'ghost'">
            {{ ORIGIN_LABEL[u.origin] }}
          </span>
          {{ u.stem }}
        </div>
        <ul class="ehr-opts">
          <li v-for="(o, i) in u.options" :key="i" :class="optClass(u, i)" @click="toggle(u, i)">
            <span class="ehr-opt-letter">{{ letters[i] }}</span>{{ o }}
          </li>
        </ul>
        <div v-if="activeMode === 'instant' && u.kind !== 'single' && !isRevealed(u)" class="ehr-q-instant-bar">
          <button type="button" class="ehr-btn small" :disabled="!(picked[u.key]?.length)" @click="checkOne(u)">
            核对本题
          </button>
          <span class="ehr-muted">多选/不定项：错选不得分，少选每项得 0.5 分</span>
        </div>
        <div v-if="isRevealed(u)" class="ehr-explain" :class="{ ok: unitScore(u) === fullScore(u) }">
          <div>
            <strong>{{ unitScore(u) === fullScore(u) ? '✔ 正确' : unitScore(u) > 0 ? `◐ 少选，得 ${unitScore(u)} 分` : '✘ 错误' }}</strong>
            · 答案：{{ u.answer.map((a) => letters[a]).join('') }}
            <span v-if="u.point" class="ehr-muted">｜考点：{{ u.point }}</span>
          </div>
          <div>{{ u.explain }}</div>
          <div v-if="u.basis" class="ehr-explain-basis">
            <SourceBadge :text="u.basis" />
          </div>
        </div>
      </div>

      <div class="ehr-quiz-actions">
        <button v-if="!submitted" type="button" class="ehr-btn primary" @click="submit">
          {{ activeMode === 'instant' ? '结算全卷总分并查看全部解析' : '提交并查看解析' }}
        </button>
        <button v-else type="button" class="ehr-btn" @click="reset">重新作答</button>
        <span v-if="(submitted || checkedCount) && mode === 'chapter'" class="ehr-muted">未得满分的题目已自动加入错题本</span>
      </div>
    </template>
  </div>
</template>
