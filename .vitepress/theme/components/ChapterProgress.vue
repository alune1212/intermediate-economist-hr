<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapters, partLink, partOf, subjects } from '../../data/chapters'
import { REVIEW_DAYS } from '../../data/plan'
import { addDays } from '../calendar'
import { studyDate as now } from '../study-clock'
import { validBookmark } from '../study'
import LearningPrompt from './LearningPrompt.vue'
import { focusReading, toggleFocusReading } from '../reading-focus'
import { getProgress, setReadingMode, setStatus, state, stateVersion, toggleReview } from '../store'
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
const saved = computed(() => chapter.value && validBookmark(chapter.value, rec.value))
const evidence = computed(() => rec.value.evidence?.variant)
const rated = computed(() => mounted.value ? Object.entries(state.ratings ?? {})
  .filter(([key, rating]) => key.startsWith(props.id + ':') && rating.level !== 'known')
  .map(([key]) => Number(key.split(':')[1])) : [])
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

    <LearningPrompt v-if="chapter" :key="id + stateVersion" :chapter="chapter" />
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
          {{ mounted && focusReading ? '恢复侧栏和目录' : '隐藏侧栏和目录' }}
        </button>
        <a v-if="saved" :href="'#section-' + saved.section" class="ehr-chapter-nav-link">继续第 {{ saved.section }} 节</a>
        <a v-else :href="coreJumpHref" class="ehr-chapter-nav-link">进入正文</a>
        <a href="#自测题" class="ehr-chapter-nav-link accent">章末自测</a>
      </div>
    </div>

    <div class="ehr-settings">
      <details>
        <summary>阅读模式 · {{ mode === 'guided' ? '沉浸读书' : '备考冲刺' }}</summary>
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
            {{ mode === 'guided' ? '展开案例和随堂题，收起考纲' : '展开考纲，收起案例和随堂题' }}
          </span>
        </div>

      </details>
      <details>
        <summary>进度与复习<template v-if="rec.status !== 'todo'"> · {{ STATUS_LABEL[rec.status] }}</template></summary>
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

        <div class="ehr-progress-row ehr-review-row">
          <span class="ehr-label">间隔复习</span>
          <span v-if="!rec.firstDate" class="ehr-muted">保存一节或标记为学习中，即可开始打卡。</span>
          <div class="ehr-review-checks">
            <label
              v-for="(d, i) in REVIEW_DAYS"
              :key="d"
              class="ehr-check"
              :class="{ checked: rec.reviews[i] }"
            >
              <input
                type="checkbox"
                :disabled="!rec.firstDate"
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
        <p v-if="quiz && !rec.firstDate" class="ehr-muted">已自测，尚未安排复习。选择「学习中」开始计时。</p>
        <p v-if="rec.status === 'todo' && rec.firstDate" class="ehr-muted">改回未开始会保留首学日、书签和复习日程。</p>
        <p v-if="evidence" class="ehr-muted">
          {{ evidence.firstAt && rec.firstDate && evidence.firstAt > rec.firstDate ? '隔日变式' : '变式' }}首答{{ evidence.firstCorrect ? '正确' : '有误' }}，最近一次{{ evidence.result === 'correct' ? '答对' : '答错' }}。
        </p>
        <p class="ehr-muted">「已巩固」由你自评。手动打卡只记录哪次复习已完成，不计入自测成绩。</p>
      </details>
    </div>
    <div v-if="rated.length" class="ehr-muted">
      还有 {{ rated.length }} 张速记卡没把握
      <a v-for="number in rated" :key="number" :href="'#recall-' + number">第 {{ number }} 张</a>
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
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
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
.ehr-settings {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2) var(--ehr-s-5);
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-sm);
}
.ehr-settings details[open] { width: 100%; }
.ehr-settings summary { padding-block: var(--ehr-s-2); cursor: pointer; font-weight: 600; }
.ehr-settings p { margin: var(--ehr-s-2) 0; }
.ehr-muted a { display: inline-block; margin-inline-start: var(--ehr-s-3); }
@media (max-width: 520px) {
  .ehr-progress { padding: var(--ehr-s-4); }
  .ehr-chapter-nav-link { padding-inline: var(--ehr-s-2); }
}
</style>
