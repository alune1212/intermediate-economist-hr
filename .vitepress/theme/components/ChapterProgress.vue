<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapters, partOf, subjects } from '../../data/chapters'
import {
  REVIEW_DAYS,
  STATUS_LABEL,
  addDays,
  getProgress,
  loadState,
  setReadingMode,
  setStatus,
  state,
  today,
  toggleReview,
  type Status
} from '../store'

const props = defineProps<{ id: string }>()

const mounted = ref(false)
const liveStatus = ref('')

onMounted(() => {
  loadState()
  mounted.value = true
})

const chapter = computed(() => chapters.find((x) => x.id === props.id))
const catalogHref = computed(() => {
  if (!chapter.value) return withBase('/')
  const s = subjects[chapter.value.subject]
  const p = partOf(chapter.value)
  return withBase(`/${s.dir}/#part-${p.key}`)
})
const subjectShort = computed(() => (chapter.value ? subjects[chapter.value.subject].short : '课程'))

const rec = computed(() => {
  if (!mounted.value) return { status: 'todo' as Status, reviews: [false, false, false] }
  void state.progress
  return getProgress(props.id)
})
const statuses = Object.keys(STATUS_LABEL) as Status[]
const quiz = computed(() => (mounted.value ? state.quiz[props.id] : undefined))
const now = computed(() => (mounted.value ? today() : ''))
const mode = computed(() => (mounted.value ? state.readingMode : 'guided'))
const coreJumpHref = computed(() => {
  if (!mounted.value || typeof document === 'undefined') return '#正文精讲'
  return document.getElementById('正文精讲') ? '#正文精讲' : '#核心考点精讲'
})

function onSetStatus(s: Status) {
  setStatus(props.id, s)
  liveStatus.value = `本章学习状态已更新为「${STATUS_LABEL[s]}」。`
}

function onToggleReview(index: number, day: number) {
  toggleReview(props.id, index)
  const checked = getProgress(props.id).reviews[index]
  liveStatus.value = checked ? `已完成 D+${day} 间隔复习打卡。` : `已撤销 D+${day} 间隔复习打卡。`
}
</script>

<template>
  <section class="ehr-card ehr-progress" aria-label="本章学习进度与复习控制">
    <p class="ehr-sr-only" aria-live="polite">{{ liveStatus }}</p>

    <div class="ehr-chapter-nav">
      <a :href="catalogHref" class="ehr-chapter-nav-link">
        返回{{ subjectShort }}目录
      </a>
      <div class="ehr-chapter-nav-jumps">
        <a :href="coreJumpHref" class="ehr-chapter-nav-link">进入正文</a>
        <a href="#自测题" class="ehr-chapter-nav-link accent">去做本章自测</a>
      </div>
    </div>

    <div class="ehr-progress-row">
      <span class="ehr-label">学习状态</span>
      <div class="ehr-seg" role="group" aria-label="切换本章学习状态">
        <button
          v-for="s in statuses"
          :key="s"
          type="button"
          :class="['ehr-seg-btn', s, { active: rec.status === s }]"
          :aria-pressed="rec.status === s"
          @click="onSetStatus(s)"
        >
          {{ STATUS_LABEL[s] }}
        </button>
      </div>
    </div>

    <div class="ehr-progress-row">
      <span class="ehr-label">阅读模式</span>
      <div class="ehr-seg" role="group" aria-label="切换阅读模式">
        <button
          type="button"
          class="ehr-seg-btn"
          :class="{ active: mode === 'guided' }"
          :aria-pressed="mode === 'guided'"
          @click="setReadingMode('guided')"
        >
          沉浸读书
        </button>
        <button
          type="button"
          class="ehr-seg-btn"
          :class="{ active: mode === 'review' }"
          :aria-pressed="mode === 'review'"
          @click="setReadingMode('review')"
        >
          备考冲刺
        </button>
      </div>
      <span class="ehr-muted">
        {{ mode === 'guided' ? '像书一样顺着主线案例与逻辑推演通读，收起考纲干扰' : '展开考纲要求、收起长故事，聚焦考点骨架与速记复盘' }}
      </span>
    </div>

    <div class="ehr-progress-row ehr-review-row">
      <span class="ehr-label">间隔复习</span>
      <div class="ehr-review-checks">
        <label
          v-for="(d, i) in REVIEW_DAYS"
          :key="d"
          class="ehr-check"
          :class="{ checked: rec.reviews[i] }"
        >
          <input
            type="checkbox"
            :checked="rec.reviews[i]"
            @change="onToggleReview(i, d)"
          />
          <span class="ehr-num">D+{{ d }}</span>
          <small
            v-if="rec.firstDate && now"
            class="ehr-num"
            :class="{ due: !rec.reviews[i] && addDays(rec.firstDate, d) <= now }"
          >
            {{ addDays(rec.firstDate, d) }}
          </small>
        </label>
      </div>
      <div class="ehr-progress-meta ehr-num">
        <span v-if="rec.firstDate" class="ehr-muted">首学 {{ rec.firstDate }}</span>
        <span v-if="quiz" class="ehr-progress-best">自测最佳 {{ quiz.best }}/{{ quiz.bestTotal ?? quiz.total }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ehr-progress {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-4) var(--ehr-s-5);
}

.ehr-chapter-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  padding-bottom: var(--ehr-s-3);
  border-bottom: 1px solid var(--ehr-border);
}

.ehr-chapter-nav-jumps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-chapter-nav-link {
  display: inline-flex;
  align-items: center;
  min-block-size: 34px;
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-sm);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ehr-ink-2) !important;
  text-decoration: none !important;
  background-color: var(--ehr-surface-subtle);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.ehr-chapter-nav-link:hover {
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand) !important;
}

.ehr-chapter-nav-link.accent {
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand) !important;
}

.ehr-review-row {
  padding-top: var(--ehr-s-1);
}

.ehr-review-checks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3) var(--ehr-s-4);
}

.ehr-check.checked {
  color: var(--ehr-ok);
  font-weight: 600;
}

.ehr-progress-meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  margin-left: auto;
  font-size: 13px;
}

.ehr-progress-best {
  font-weight: 700;
  color: var(--ehr-ok);
}
</style>
