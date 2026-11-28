<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapters, parts, subjects, chapterLink, type Subject } from '../../data/chapters'
import { DEFAULT_EXAM_DATE } from '../../data/plan'
import { state, loadState, getProgress, addDays, today, REVIEW_DAYS } from '../store'

const mounted = ref(false)
onMounted(() => {
  loadState()
  mounted.value = true
})

const examDate = computed(() => state.examDate || DEFAULT_EXAM_DATE)
const daysLeft = computed(() => {
  const ms = new Date(examDate.value + 'T08:30:00+08:00').getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86400000))
})
const editing = ref(false)
function saveDate(e: Event) {
  const v = (e.target as HTMLInputElement).value
  state.examDate = v && v !== DEFAULT_EXAM_DATE ? v : undefined
  editing.value = false
}

function stats(list: typeof chapters) {
  let done = 0
  let learning = 0
  for (const c of list) {
    const s = getProgress(c.id).status
    if (s === 'done' || s === 'solid') done++
    else if (s === 'learning') learning++
  }
  return { done, learning, total: list.length, pct: Math.round((done / list.length) * 100) }
}

const subjectStats = computed(() =>
  (['hr', 'econ'] as Subject[]).map((s) => ({
    key: s,
    name: subjects[s].short,
    link: withBase(`/${subjects[s].dir}/`),
    ...stats(chapters.filter((c) => c.subject === s)),
    parts: parts.filter((p) => p.subject === s).map((p) => ({ name: p.name, ...stats(chapters.filter((c) => c.part === p.key)) }))
  }))
)

const dueReviews = computed(() => {
  const now = today()
  const out: { title: string; link: string; label: string; date: string }[] = []
  for (const c of chapters) {
    const r = getProgress(c.id)
    if (!r.firstDate) continue
    REVIEW_DAYS.forEach((d, i) => {
      const date = addDays(r.firstDate!, d)
      if (!r.reviews[i] && date <= now) out.push({ title: `${subjects[c.subject].short} 第 ${c.no} 章 ${c.title}`, link: withBase(chapterLink(c)), label: `D+${d}`, date })
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8)
})

const nextUp = computed(() =>
  (['hr', 'econ'] as Subject[]).map((s) => {
    const c = chapters.find((x) => x.subject === s && getProgress(x.id).status !== 'done' && getProgress(x.id).status !== 'solid')
    return c ? { subject: subjects[s].short, title: `第 ${c.no} 章 ${c.title}`, link: withBase(chapterLink(c)) } : null
  }).filter(Boolean) as { subject: string; title: string; link: string }[]
)

const mistakeCount = computed(() => Object.keys(state.mistakes).length)
const quizDone = computed(() => Object.keys(state.quiz).length)
</script>

<template>
  <div class="ehr-dash">
    <div class="ehr-dash-grid">
      <div class="ehr-card ehr-countdown">
        <div class="ehr-muted">距离考试</div>
        <div class="ehr-big">{{ mounted ? daysLeft : '—' }}<small> 天</small></div>
        <div class="ehr-muted">
          <template v-if="!editing">
            {{ examDate }}
            <span v-if="!state.examDate">（暂估）</span>
            <a href="javascript:void 0" @click="editing = true">修改</a>
          </template>
          <input v-else type="date" :value="examDate" @change="saveDate" @blur="editing = false" />
        </div>
      </div>
      <div class="ehr-card">
        <div class="ehr-muted">自测与错题</div>
        <div class="ehr-big">{{ quizDone }}<small> / 56 章已自测</small></div>
        <div>
          错题本 <a :href="withBase('/03-practice/mistakes/')"><strong>{{ mistakeCount }}</strong> 题</a>
        </div>
      </div>
      <div class="ehr-card">
        <div class="ehr-muted">继续学习</div>
        <div v-for="n in nextUp" :key="n.subject" class="ehr-next">
          <span class="ehr-tag small">{{ n.subject }}</span>
          <a :href="n.link">{{ n.title }}</a>
        </div>
        <div v-if="!nextUp.length">🎉 56 章全部完成一轮！</div>
      </div>
    </div>

    <div class="ehr-dash-grid two">
      <div v-for="s in subjectStats" :key="s.key" class="ehr-card">
        <div class="ehr-subject-head">
          <a :href="s.link"><strong>{{ s.name }}</strong></a>
          <span class="ehr-muted">{{ s.done }}/{{ s.total }} 章 · 学习中 {{ s.learning }}</span>
        </div>
        <div class="ehr-bar"><div :style="{ width: s.pct + '%' }"></div></div>
        <div v-for="p in s.parts" :key="p.name" class="ehr-part-row">
          <span>{{ p.name.replace(/^第.部分 /, '') }}</span>
          <div class="ehr-bar thin"><div :style="{ width: p.pct + '%' }"></div></div>
          <span class="ehr-muted">{{ p.done }}/{{ p.total }}</span>
        </div>
      </div>
    </div>

    <div class="ehr-card">
      <div class="ehr-subject-head">
        <strong>今日待复习</strong>
        <span class="ehr-muted">按 D+2 / D+7 / D+21 计算</span>
      </div>
      <div v-if="!dueReviews.length" class="ehr-muted">暂无到期复习。章节页把状态改为“学习中”后，会自动开始安排复习。</div>
      <div v-for="r in dueReviews" :key="r.link + r.label" class="ehr-next">
        <span class="ehr-tag small warn">{{ r.label }}</span>
        <a :href="r.link">{{ r.title }}</a>
        <span class="ehr-muted">{{ r.date }}</span>
      </div>
    </div>
  </div>
</template>
