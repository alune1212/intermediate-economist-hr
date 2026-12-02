<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapters, partLink, partOf, subjects } from '../../data/chapters'
import { REVIEW_DAYS } from '../../data/plan'
import { addDays, today } from '../calendar'
import { focusReading, toggleFocusReading } from '../reading-focus'
import { getProgress, setReadingMode, setStatus, state, toggleReview } from '../store'
import { DEFAULT_READING_MODE, STATUS_LABEL, STATUSES, bestScoreTotal, emptyProgress, type Status } from '../study-state'

const props = defineProps<{ id: string }>()

const mounted = ref(false)
const liveStatus = ref('')

onMounted(() => {
  mounted.value = true
})

const chapter = computed(() => chapters.find((x) => x.id === props.id))
const catalogHref = computed(() => withBase(chapter.value ? partLink(partOf(chapter.value)) : '/'))
const subjectShort = computed(() => (chapter.value ? subjects[chapter.value.subject].short : '课程'))

const rec = computed(() => mounted.value ? getProgress(props.id) : emptyProgress())
const quiz = computed(() => (mounted.value ? state.quiz[props.id] : undefined))
const now = computed(() => (mounted.value ? today() : ''))
const mode = computed(() => (mounted.value ? state.readingMode : DEFAULT_READING_MODE))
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

function onToggleFocusReading() {
  const next = toggleFocusReading()
  liveStatus.value = next ? '已进入专注精读视图，侧栏与大纲已收起。' : '已退出专注精读视图，恢复完整导航。'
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
        <button
          type="button"
          class="ehr-chapter-nav-link ehr-focus-toggle"
          :class="{ active: mounted && focusReading }"
          :aria-pressed="mounted && focusReading"
          @click="onToggleFocusReading"
        >
          {{ mounted && focusReading ? '退出专注精读' : '专注精读' }}
        </button>
        <a :href="coreJumpHref" class="ehr-chapter-nav-link">进入正文</a>
        <a href="#自测题" class="ehr-chapter-nav-link accent">去做本章自测</a>
      </div>
    </div>

    <div class="ehr-progress-row">
      <span class="ehr-label">学习状态</span>
      <div class="ehr-seg ehr-status-seg" role="group" aria-label="切换本章学习状态">
        <button
          v-for="s in STATUSES"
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
        <span v-if="quiz" class="ehr-progress-best">自测最佳 {{ quiz.best }}/{{ bestScoreTotal(quiz) }}</span>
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
  border: 1px solid var(--ehr-border-strong);
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  color: var(--ehr-ink-2) !important;
  text-decoration: none !important;
  background-color: transparent;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ehr-chapter-nav-link:hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand) !important;
}

.ehr-chapter-nav-link.accent {
  border-color: var(--ehr-border-mission);
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand) !important;
}

.ehr-focus-toggle {
  display: none;
  cursor: pointer;
}

@media (min-width: 1280px) {
  .ehr-focus-toggle {
    display: inline-flex;
  }
}

.ehr-focus-toggle.active {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand) !important;
}

@media (max-width: 520px) {
  .ehr-status-seg {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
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
  font-size: var(--ehr-fs-caption);
}

.ehr-progress-best {
  font-weight: 700;
  color: var(--ehr-ok);
}
</style>
