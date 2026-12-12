<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapterLink, type Chapter } from '../../data/chapters'
import { lessons, sectionPrompts } from '../../data/lessons'
import { addEvidence, getProgress, setRevisit } from '../store'
import { reviewSection } from '../study'
import { isCompleted } from '../study-state'
import { flatten, type Unit } from '../quiz-core'
import { loadQuiz } from '../quiz'

const props = defineProps<{ chapter: Chapter; reviewIndex?: number; extraSection?: number }>()
const emit = defineEmits<{ reviewed: [] }>()
const id = props.chapter.id
const lesson = lessons[id]
const practice = props.extraSection !== undefined
const opening = !practice && props.reviewIndex === undefined
const progress = getProgress(id)
const section = props.extraSection ?? (opening ? lesson.section : reviewSection(props.chapter, progress, lesson.section, props.reviewIndex))
const original = practice || section !== lesson.section
const oralOnly = sectionPrompts[id + ':' + section]
const choice = !original && (opening || props.reviewIndex === 1)
const variant = !opening && choice
const evidenceKey = opening ? 'open' : variant ? 'variant' : props.reviewIndex === 2 ? 'transfer' : 'recall'
const previous = !opening && progress.evidence?.[evidenceKey]
const picked = ref<number | null>(null)
const revealed = ref(false)
const rating = ref('')
const firstButton = ref<HTMLButtonElement>()
const unit = ref<Unit>()
const loading = ref(original && !oralOnly)
const loadError = ref(false)
const href = (opening ? '' : withBase(chapterLink(props.chapter))) + '#section-' + section

// 选读其他节或读者单独预约时，仅调取本节原题。绝不把原题重练算作独立新题。
async function fetchExample() {
  loading.value = true
  loadError.value = false
  try {
    const file = await loadQuiz(id)
    if (file) {
      const items = flatten(file).filter(u => u.section === section && u.kind !== 'case')
      if (items.length) unit.value = items[(props.reviewIndex ?? 0) % items.length]
    } else loadError.value = true
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => { if (loading.value) void fetchExample() })

const oral = computed(() => {
  if (original) {
    if (oralOnly) return oralOnly
    const u = unit.value
    return u
      ? { stem: u.stem, why: '参考选项 ' + u.answer.map(i => 'ABCDE'[i]).join('、') + '。' + u.explain }
      : { stem: '回想「' + props.chapter.sections[section - 1] + '」。你能举一个例子，说出判断依据吗？', why: '请打开本节讲义，核对你的例子是否符合原文条件。' }
  }
  if (id === 'hr-07' && props.reviewIndex === 0) return {
    stem: '小吴已经会查工单，提交时仍提示“权限不足”。卡在哪里？继续练检索有用吗？',
    why: '权限是完成工作必需的条件。检索技能已经过关，应当先解决工作环境中的权限限制。'
  }
  if (props.reviewIndex === 2) {
    const performance = getProgress('hr-16')
    if (id === 'hr-07' && !isCompleted(performance.status) && !performance.studied?.includes(3)) return {
      stem: '退款权限已开通，小吴也会操作。他说多结几单拿到的奖励对自己没吸引力。现在应该查什么？',
      why: '能力和工作条件都具备了。现在要看激励，先了解小吴看重什么，再讨论奖励办法。'
    }
    return lesson.transfer
  }
  return {
    stem: lesson.open.stem,
    why: lesson.open.options[lesson.open.answer] + '。' + lesson.open.why
  }
})
const question = variant ? lesson.variant : lesson.open
const done = computed(() => choice ? picked.value !== null : !!rating.value)
const correct = computed(() => picked.value === question.answer)
const needsPractice = computed(() => choice ? !correct.value : rating.value === 'unsure')
const heading = opening ? '先试一道题' : original ? '本节回忆' : variant
  ? previous ? '变式重练' : '换个情境'
  : props.reviewIndex === 2 ? '说说你会怎么做' : '先凭记忆回答'

function pick(index: number) {
  if (picked.value !== null) return
  picked.value = index
  addEvidence(id, evidenceKey, correct.value ? 'correct' : 'wrong')
}

function rate(value: 'recalled' | 'unsure') {
  rating.value = value
  if (!original) addEvidence(id, evidenceKey, value)
}

function tryTomorrow() {
  setRevisit(id, section, true)
  if (!practice) emit('reviewed')
}

function reset() {
  picked.value = null
  nextTick(() => firstButton.value?.focus())
}
</script>

<template>
  <section :id="opening ? 'first-question' : undefined" class="ehr-prompt" :aria-label="heading">
    <div class="ehr-prompt-head">
      <strong>{{ heading }}</strong>
      <span v-if="opening">不计入章测</span>
      <span v-else-if="original">{{ unit ? '原题重练' : '口头回忆' }}</span>
      <span v-else-if="!choice">口述后核对</span>
    </div>
    <template v-if="loading">正在找这一节的练习…</template>
    <template v-else>
      <p class="ehr-prompt-stem">{{ choice ? question.stem : oral.stem }}</p>
      <template v-if="choice">
        <div class="ehr-prompt-options">
          <button
            v-for="(opt, i) in question.options" :key="i"
            :ref="el => { if (i === 0) firstButton = el as HTMLButtonElement }"
            type="button" :aria-pressed="picked === i" :aria-disabled="picked !== null"
            :class="{ correct: picked !== null && i === question.answer, missed: picked === i && !correct }"
            @click="pick(i)"
          >
            <span>{{ 'ABCDE'[i] }}</span>{{ opt }}
            <small v-if="picked !== null && i === question.answer">正确</small>
            <small v-else-if="i === picked">你的选择</small>
          </button>
        </div>
        <div aria-live="polite">
          <p v-if="picked !== null" class="ehr-why">
            <strong>{{ correct ? '答对了。' : '应选 ' + 'ABCDE'[question.answer] + '。' }}</strong>{{ question.why }}
            <button type="button" class="ehr-link-btn" @click="reset">再答一次</button>
          </p>
        </div>
      </template>
      <template v-else>
        <button v-if="loadError" class="ehr-link-btn" type="button" @click="fetchExample">原题没加载成功，重试</button>
        <div v-if="unit">
          <div v-for="(option, i) in unit.options" :key="i">{{ 'ABCDE'[i] }}. {{ option }}</div>
        </div>
        <button v-if="!revealed" class="ehr-btn-outline" type="button" @click="revealed = true">核对思路</button>
        <div v-else>
          <p class="ehr-why">{{ oral.why }}</p>
          <button type="button" class="ehr-link-btn" :aria-pressed="rating === 'recalled'" @click="rate('recalled')">讲清楚了</button>
          <button type="button" class="ehr-link-btn" :aria-pressed="rating === 'unsure'" @click="rate('unsure')">还没想清楚</button>
        </div>
      </template>
      <div class="ehr-prompt-links">
        <a :href="opening && !done ? '#本章导读' : href">{{ opening && !done ? '直接读讲义' : (opening ? '读第 ' : '回看第 ') + section + ' 节' }}</a>
        <template v-if="done && !opening">
          <button v-if="needsPractice" type="button" class="ehr-btn-primary" @click="tryTomorrow">
            {{ practice ? '改到明天再练' : '本次打卡，明天再练' }}
          </button>
          <button :class="needsPractice ? 'ehr-link-btn' : 'ehr-btn-primary'" type="button" @click="emit('reviewed')">
            {{ practice ? '结束这次加练' : needsPractice ? '仅完成本次复习' : '完成这次复习' }}
          </button>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
.ehr-prompt {
  font-size: var(--ehr-fs-md);
  line-height: 1.65;
  color: var(--ehr-ink);
  scroll-margin-top: var(--ehr-sticky-offset);
}
.ehr-prompt-head, .ehr-prompt-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ehr-s-2) var(--ehr-s-4);
  margin-top: var(--ehr-s-3);
  color: var(--ehr-brand);
  font-size: var(--ehr-fs-sm);
}
.ehr-prompt-head { justify-content: space-between; margin-top: 0; }
.ehr-prompt-head span { color: var(--ehr-ink-3); }
.ehr-prompt .ehr-prompt-stem {
  margin: var(--ehr-s-2) 0 var(--ehr-s-3);
  font-size: var(--ehr-fs-lg);
  font-weight: 600;
  line-height: 1.6;
  text-wrap: pretty;
}
.ehr-prompt-options { display: grid; gap: var(--ehr-s-2); }
.ehr-prompt-options button {
  display: flex;
  align-items: baseline;
  gap: var(--ehr-s-3);
  text-align: left;
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-border-strong);
  padding: var(--ehr-s-2) var(--ehr-s-3);
  min-height: 46px;
  background: var(--ehr-surface);
}
.ehr-prompt-options button span { font-weight: 700; }
.ehr-prompt-options small { margin-inline-start: auto; flex-shrink: 0; }
.ehr-prompt-options button[aria-disabled="false"]:hover,
.ehr-link-btn[aria-pressed="true"] {
  background: var(--ehr-brand-soft);
  border-color: var(--ehr-brand);
}
.ehr-prompt-options .correct { color: var(--ehr-ok); background: var(--ehr-ok-soft); border-color: var(--ehr-ok-border); }
.ehr-prompt-options .missed { color: var(--ehr-warn); background: var(--ehr-warn-soft); border-color: var(--ehr-warn-border); }
.ehr-prompt .ehr-why { margin: var(--ehr-s-3) 0; line-height: 1.75; }
.ehr-prompt-links a { text-decoration: underline; text-underline-offset: 4px; }
</style>
