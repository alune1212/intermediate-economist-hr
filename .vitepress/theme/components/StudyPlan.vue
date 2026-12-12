<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { DEFAULT_EXAM_DATE, phases } from '../../data/plan'
import { state } from '../store'
import { evaluatePhase, evaluatePlanOverall } from '../study'
import { daysToExam as daysLeft, studyDate as now } from '../study-clock'
import { openExamDateDialog } from '../dialog'

const mounted = ref(false)

onMounted(() => {
  mounted.value = true
})

const examDate = computed(() => (mounted.value && state.examDate ? state.examDate : DEFAULT_EXAM_DATE))
const isEstimatedExamDate = computed(() => !mounted.value || !state.examDate)
const overall = computed(() => evaluatePlanOverall(phases, now.value))

const rows = computed(() =>
  phases.map((p, idx) => {
    const res = evaluatePhase(p, now.value)
    let stateLabel = '待开始'
    if (res.state === 'past') stateLabel = '已结束'
    else if (res.state === 'current') stateLabel = `本阶段时间已过 ${res.pct}%`
    else if (overall.value.status === 'pre-start' && idx === 0) stateLabel = '即将开启'
    return { ...p, index: idx + 1, ...res, stateLabel }
  })
)

function onOpenExamDate(e: Event) {
  openExamDateDialog(e.currentTarget as HTMLElement | null)
}
</script>

<template>
  <section class="ehr-plan" aria-label="五阶段备考计划看板">
    <div class="ehr-card ehr-plan-banner">
      <div class="ehr-plan-banner-main">
        <div class="ehr-plan-status-row">
          <strong>总体备考节奏</strong>
          <span
            v-if="mounted"
            class="ehr-tag"
            :class="{
              warn: overall.status === 'pre-start',
              ghost: overall.status === 'ended'
            }"
          >
            <template v-if="overall.status === 'pre-start'">
              计划尚未开始（将于 {{ overall.firstStart }} 启动）
            </template>
            <template v-else-if="overall.status === 'in-progress'">
              进行中：阶段 {{ overall.currentIndex + 1 }}
            </template>
            <template v-else>
              既定阶段周期已结束
            </template>
          </span>
        </div>
        <p class="ehr-muted ehr-num">
          目标考试日期：{{ examDate }}<template v-if="isEstimatedExamDate">（暂估）</template>，距考 {{ daysLeft !== null ? daysLeft : '—' }} 天
        </p>
        <p class="ehr-muted">五阶段采用固定示例日历。调整目标日只改变倒计时，阶段日期保持不变。</p>
      </div>
      <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="onOpenExamDate">
        调整目标考试日期
      </button>
    </div>

    <div
      v-for="p in rows"
      :key="p.key"
      class="ehr-card ehr-phase"
      :class="[p.state]"
    >
      <div class="ehr-subject-head">
        <div class="ehr-phase-title-wrap">
          <strong>阶段 {{ p.index }}　{{ p.name }}</strong>
          <span
            class="ehr-tag small"
            :class="{
              ok: p.state === 'past',
              warn: p.state === 'future' && overall.status === 'pre-start' && p.index === 1,
              ghost: p.state === 'future' && !(overall.status === 'pre-start' && p.index === 1)
            }"
          >
            {{ p.stateLabel }}
          </span>
        </div>
        <span class="ehr-muted ehr-num">{{ p.start }} 至 {{ p.end }}</span>
      </div>

      <progress
        v-if="p.state === 'current'"
        class="ehr-progress-native thin ehr-phase-progress"
        :value="p.pct"
        max="100"
        :aria-label="`阶段 ${p.index} ${p.name} 时间进度 ${p.pct}%`"
      />

      <p class="ehr-phase-goal">{{ p.goal }}</p>
      <ul class="ehr-phase-tasks">
        <li v-for="t in p.tasks" :key="t">{{ t }}</li>
      </ul>
      <p class="ehr-phase-milestone"><strong>阶段里程碑：</strong>{{ p.milestone }}</p>
    </div>
  </section>
</template>

<style scoped>
.ehr-plan {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-4);
  margin: var(--ehr-s-5) 0;
}

.ehr-plan .ehr-card {
  margin: 0;
}

.ehr-plan-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-4);
  background-color: var(--ehr-surface-mission);
  border-color: var(--ehr-border-mission);
}

.ehr-plan-banner-main {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-1);
}

.ehr-plan-banner-main p {
  margin: 0 !important;
}

.ehr-plan-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-phase.current {
  border: 1.5px solid var(--ehr-brand);
  box-shadow: 0 4px 16px var(--ehr-brand-ring);
}

.ehr-phase.past {
  border-color: var(--ehr-ok-border);
}

.ehr-phase-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-phase-progress {
  margin: var(--ehr-s-1) 0 var(--ehr-s-2);
}

.ehr-phase-goal {
  margin: var(--ehr-s-2) 0 var(--ehr-s-3) !important;
  color: var(--ehr-ink);
}

.ehr-phase-tasks {
  margin: 0 0 var(--ehr-s-3) !important;
}

.ehr-phase-milestone {
  margin: 0 !important;
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink-2);
}
</style>
