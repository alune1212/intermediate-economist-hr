<script setup lang="ts">
import { selectNextMissionChapter, validBookmark } from '../study'
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import {
  chapters,
  chapterLink,
  orderedChapters,
  orderedParts,
  partAnchorId,
  subjects,
  type HrOrderMode,
  type Subject
} from '../../data/chapters'
import {
  buildCatalogHref,
  catalogFilterKeys,
  catalogFilters,
  parseCatalogFilter,
  type CatalogFilter
} from '../catalog'
import { pushCatalogFilter, routeSearch, syncRouteSearch } from '../navigation'
import { getProgress, state } from '../store'
import { DEFAULT_STATUS, STATUS_LABEL, bestScoreTotal, emptyProgress, isCompleted } from '../study-state'

const props = defineProps<{ subject: Subject }>()
const hrBookOrder = orderedChapters('hr', 'book')

const mounted = ref(false)
const hrOrder = ref<HrOrderMode>('recommended')

onMounted(() => {
  syncRouteSearch()
  mounted.value = true
})

watch(
  () => props.subject,
  () => {
    syncRouteSearch()
  }
)

const activeFilter = computed<CatalogFilter>(() => {
  if (!mounted.value) return 'all'
  return parseCatalogFilter(routeSearch.value)
})

const otherSubject = computed<Subject>(() => (props.subject === 'hr' ? 'econ' : 'hr'))
const otherSubjectHref = computed(() =>
  withBase(buildCatalogHref(otherSubject.value, activeFilter.value))
)

const subjectChapters = computed(() => chapters
  .filter((chapter) => chapter.subject === props.subject)
  .map((chapter) => ({
    chapter,
    status: mounted.value ? getProgress(chapter.id).status : DEFAULT_STATUS
  })))
const doneCount = computed(() => subjectChapters.value.filter(({ status }) => isCompleted(status)).length)
const masteryCounts = computed(() => {
  const counts = { solid: 0, done: 0, learning: 0, todo: 0 }
  for (const row of subjectChapters.value) {
    counts[row.status] += 1
  }
  return counts
})
const masterySegments = computed(() => {
  const total = subjectChapters.value.length || 1
  const items = [
    { key: 'solid', label: STATUS_LABEL.solid, count: masteryCounts.value.solid },
    { key: 'done', label: STATUS_LABEL.done, count: masteryCounts.value.done },
    { key: 'learning', label: STATUS_LABEL.learning, count: masteryCounts.value.learning },
    { key: 'todo', label: STATUS_LABEL.todo, count: masteryCounts.value.todo }
  ]
  return items.map((item) => ({
    ...item,
    pct: (item.count / total) * 100
  }))
})
const masterySummaryLabel = computed(() => {
  const c = masteryCounts.value
  return `${subjects[props.subject].short}共 ${subjectChapters.value.length} 章掌握分布：已巩固 ${c.solid} 章、一轮完成 ${c.done} 章、学习中 ${c.learning} 章、未开始 ${c.todo} 章`
})
const nextSubjectChapter = computed(() => {
  const ordered = orderedChapters(props.subject, props.subject === 'hr' ? hrOrder.value : 'book')
  const read = mounted.value ? getProgress : emptyProgress
  const chapter = selectNextMissionChapter(read, ordered)
  if (!chapter) return null
  const progress = read(chapter.id)
  const saved = progress.status === 'learning' && validBookmark(chapter, progress)
  const anchor = saved ? '#section-' + saved.section : '#first-question'
  return { chapter, status: progress.status, href: withBase(chapterLink(chapter)) + anchor, saved }
})
const filterOptions = computed(() => catalogFilterKeys.map((key) => {
  const { label, matches } = catalogFilters[key]
  const count = subjectChapters.value.filter(({ chapter, status }) => matches(chapter, status)).length
  return { key, label, count }
}))

const groups = computed(() => {
  const partList = orderedParts(props.subject, props.subject === 'hr' ? hrOrder.value : 'book')
  const { matches } = catalogFilters[activeFilter.value]
  return partList
    .map((p) => {
      const partChapters = subjectChapters.value.filter(({ chapter }) => chapter.part === p.key)
      const matched = partChapters
        .filter(({ chapter, status }) => matches(chapter, status))
        .map((row) => ({
          ...row,
          link: withBase(chapterLink(row.chapter)),
          quiz: mounted.value ? state.quiz[row.chapter.id] : undefined
        }))
      return {
        part: p,
        total: partChapters.length,
        doneCount: partChapters.filter(({ status }) => isCompleted(status)).length,
        rows: matched
      }
    })
    .filter((g) => g.rows.length > 0)
})

const totalMatched = computed(() => groups.value.reduce((sum, g) => sum + g.rows.length, 0))

function selectFilter(next: CatalogFilter) {
  pushCatalogFilter(next)
}

function resetFilter() {
  pushCatalogFilter('all')
}

function setHrOrder(mode: HrOrderMode) {
  hrOrder.value = mode
}
</script>

<template>
  <div class="ehr-catalog">
    <!-- 顶部控制栏：四态掌握条 + 筛选 + 排序 + 跨科入口 -->
    <div class="ehr-catalog-toolbar">
      <div class="ehr-catalog-summary">
        <span class="ehr-catalog-count ehr-num">
          共 {{ subjectChapters.length }} 章，已完成 {{ doneCount }} 章
        </span>
        <div class="ehr-catalog-summary-actions">
          <a
            v-if="nextSubjectChapter"
            :href="nextSubjectChapter.href"
            class="ehr-text-action ehr-continue-action ehr-num"
          >
            {{ nextSubjectChapter.status === 'learning' ? '继续学习' : '从这节开始' }} · 第 {{ nextSubjectChapter.chapter.no }} 章<span v-if="nextSubjectChapter.saved"> 第 {{ nextSubjectChapter.saved.section }} 节</span>
          </a>
          <a :href="otherSubjectHref" class="ehr-text-action ehr-cross-subject">
            切换至{{ subjects[otherSubject].short }}目录
            <span v-if="activeFilter !== 'all'" class="ehr-cross-note">（保留当前筛选）</span>
          </a>
        </div>
      </div>

      <div class="ehr-mastery-strip">
        <div class="ehr-mastery-bar" role="img" :aria-label="masterySummaryLabel">
          <span
            v-for="seg in masterySegments.filter((s) => s.count > 0)"
            :key="seg.key"
            class="ehr-mastery-seg"
            :class="seg.key"
            :style="{ flexGrow: seg.count }"
          />
        </div>
        <ul class="ehr-mastery-legend ehr-num" aria-label="四态章节计数">
          <li v-for="seg in masterySegments" :key="seg.key" class="ehr-mastery-item">
            <span class="ehr-mastery-dot" :class="seg.key" aria-hidden="true" />
            <span>{{ seg.label }} {{ seg.count }}</span>
          </li>
        </ul>
      </div>

      <div class="ehr-catalog-controls">
        <div class="ehr-filter-group" role="group" aria-label="按学习维度筛选章节">
          <button
            v-for="opt in filterOptions"
            :key="opt.key"
            type="button"
            class="ehr-filter-btn ehr-num"
            :aria-pressed="activeFilter === opt.key"
            @click="selectFilter(opt.key)"
          >
            {{ opt.label }}
            <span class="ehr-filter-num">{{ opt.count }}</span>
          </button>
        </div>

        <div
          v-if="subject === 'hr'"
          class="ehr-order-group"
          role="group"
          aria-label="人力实务章节排列顺序"
        >
          <button
            type="button"
            class="ehr-order-btn"
            :aria-pressed="hrOrder === 'recommended'"
            @click="setHrOrder('recommended')"
          >
            推荐学习顺序
          </button>
          <button
            type="button"
            class="ehr-order-btn"
            :aria-pressed="hrOrder === 'book'"
            @click="setHrOrder('book')"
          >
            教材章序（{{ hrBookOrder[0]?.no }} 至 {{ hrBookOrder.at(-1)?.no }}）
          </button>
        </div>
      </div>
    </div>

    <!-- 空筛选结果 -->
    <div v-if="totalMatched === 0" class="ehr-catalog-empty">
      <p class="ehr-empty-title">当前筛选条件下暂无匹配章节</p>
      <p class="ehr-empty-desc">
        <template v-if="activeFilter === 'todo'">
          本科目全部章节均已完成一轮或已巩固，可以去错题本或速查页做考前复盘。
        </template>
        <template v-else>
          可以重置筛选查看本科目的全部章节，或切换至另一科目继续筛选。
        </template>
      </p>
      <div class="ehr-empty-actions">
        <button type="button" class="ehr-btn-primary ehr-btn-compact" @click="resetFilter">
          查看全部章节
        </button>
        <a :href="otherSubjectHref" class="ehr-btn-outline ehr-btn-compact">
          查看{{ subjects[otherSubject].short }}
        </a>
      </div>
    </div>

    <!-- 分组章节卡片网格 -->
    <section
      v-for="group in groups"
      :key="group.part.key"
      :id="partAnchorId(group.part)"
      class="ehr-catalog-group"
      :aria-labelledby="`part-heading-${group.part.key}`"
    >
      <div class="ehr-group-head">
        <h2 :id="`part-heading-${group.part.key}`" class="ehr-group-title">
          {{ group.part.name }}
        </h2>
        <span class="ehr-group-meta ehr-num">
          <template v-if="activeFilter === 'all'">
            已完成 {{ group.doneCount }} / {{ group.total }} 章
          </template>
          <template v-else>
            命中 {{ group.rows.length }} / {{ group.total }} 章
          </template>
        </span>
      </div>

      <div class="ehr-ch-grid">
        <article
          v-for="row in group.rows"
          :key="row.chapter.id"
          class="ehr-ch-card"
          :class="[row.status]"
        >
          <div class="ehr-ch-top">
            <span class="ehr-ch-no ehr-num">第 {{ row.chapter.no }} 章</span>
            <span
              class="ehr-stars ehr-ch-stars"
              role="img"
              :aria-label="`考频重要度 ${row.chapter.stars} 星，满分 5 星`"
            >
              <span aria-hidden="true">{{ '★'.repeat(row.chapter.stars) }}{{ '☆'.repeat(5 - row.chapter.stars) }}</span>
            </span>
            <span :class="['ehr-status', row.status]">
              {{ row.quiz && row.status === 'todo' ? '已自测' : STATUS_LABEL[row.status] }}
            </span>
          </div>

          <h3 class="ehr-ch-title">
            <a :href="row.link" class="ehr-ch-link">{{ row.chapter.title }}</a>
          </h3>

          <p v-if="row.chapter.majorChange2026" class="ehr-ch-change">
            <span class="ehr-tag small warn">2026 重点变动</span>
            <span class="ehr-ch-change-text">{{ row.chapter.changes2026 }}</span>
          </p>

          <div class="ehr-ch-foot ehr-num">
            <span class="ehr-ch-sections">共 {{ row.chapter.sections.length }} 节</span>
            <span v-if="row.quiz && !getProgress(row.chapter.id).firstDate">尚未安排复习</span>
            <span v-if="row.quiz" class="ehr-ch-score">
              最佳 {{ row.quiz.best }}/{{ bestScoreTotal(row.quiz) }}
            </span>
            <span v-else class="ehr-ch-score pending">待自测</span>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.ehr-catalog {
  margin-top: var(--ehr-s-6);
}

.ehr-catalog-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-4);
  padding: var(--ehr-s-5);
  margin-bottom: var(--ehr-s-7);
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-lg);
}

.ehr-catalog-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
}

.ehr-catalog-summary-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-continue-action {
  background-color: var(--ehr-brand-soft);
}

.ehr-catalog-count {
  font-size: var(--ehr-fs-body-sm);
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-mastery-strip {
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-2);
}

.ehr-mastery-bar {
  display: flex;
  gap: 2px;
  block-size: 8px;
  width: 100%;
  border-radius: var(--ehr-r-pill);
  overflow: hidden;
  background-color: var(--ehr-surface-subtle);
}

.ehr-mastery-seg {
  height: 100%;
  min-inline-size: 4px;
}

.ehr-mastery-seg.solid {
  background-color: var(--ehr-ok);
}

.ehr-mastery-seg.done {
  background-color: var(--ehr-brand);
}

.ehr-mastery-seg.learning {
  background-color: var(--ehr-warn);
}

.ehr-mastery-seg.todo {
  background-color: var(--ehr-border);
}

.ehr-mastery-legend {
  list-style: none;
  margin: 0 !important;
  padding: 0 !important;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2) var(--ehr-s-4);
  font-size: var(--ehr-fs-xs);
  color: var(--ehr-ink-2);
}

.ehr-mastery-item {
  display: inline-flex;
  align-items: center;
  gap: var(--ehr-s-1);
  margin: 0 !important;
  line-height: 1.4 !important;
  white-space: nowrap;
}

.ehr-mastery-dot {
  inline-size: 8px;
  block-size: 8px;
  border-radius: var(--ehr-r-pill);
  flex-shrink: 0;
}

.ehr-mastery-dot.solid {
  background-color: var(--ehr-ok);
}

.ehr-mastery-dot.done {
  background-color: var(--ehr-brand);
}

.ehr-mastery-dot.learning {
  background-color: var(--ehr-warn);
}

.ehr-mastery-dot.todo {
  background-color: var(--ehr-border-strong);
}

@media (forced-colors: active) {
  .ehr-mastery-bar {
    border: 1px solid CanvasText;
  }

  .ehr-mastery-seg.solid,
  .ehr-mastery-seg.done {
    background-color: Highlight;
  }

  .ehr-mastery-seg.learning {
    background-color: CanvasText;
  }
}

.ehr-cross-note {
  font-weight: 500;
  color: var(--ehr-ink-2);
}

.ehr-catalog-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
}

.ehr-filter-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--ehr-s-2);
  min-block-size: 38px;
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
  border: 1.5px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ehr-filter-btn:hover {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-filter-btn[aria-pressed="true"] {
  background-color: var(--ehr-brand);
  border-color: var(--ehr-brand);
  color: var(--ehr-ink-on-accent);
}

.ehr-filter-num {
  font-size: var(--ehr-fs-xs);
  opacity: 0.9;
}

.ehr-order-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-1);
  padding: var(--ehr-s-1);
  background-color: var(--ehr-surface-subtle);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
}

.ehr-order-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--ehr-s-2);
  min-block-size: 34px;
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-sm);
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ehr-order-btn:hover {
  color: var(--ehr-ink);
  background-color: var(--ehr-surface-hover);
}

.ehr-order-btn[aria-pressed="true"] {
  background-color: var(--ehr-surface);
  border-color: var(--ehr-border-mission);
  color: var(--ehr-brand);
}

.ehr-catalog-empty {
  padding: var(--ehr-s-8) var(--ehr-s-6);
  text-align: center;
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-lg);
}

.ehr-empty-title {
  margin: 0 0 var(--ehr-s-2);
  font-size: var(--ehr-fs-title-sm);
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-empty-desc {
  margin: 0 0 var(--ehr-s-5);
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink-2);
}

.ehr-empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--ehr-s-3);
}

.ehr-catalog-group {
  margin-bottom: var(--ehr-s-8);
  scroll-margin-top: var(--ehr-sticky-offset);
}

.ehr-group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  margin-bottom: var(--ehr-s-4);
  padding-bottom: var(--ehr-s-2);
  border-bottom: 1px solid var(--ehr-border);
}

.ehr-group-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: var(--ehr-fs-title);
  font-weight: 700;
  color: var(--ehr-ink);
  line-height: 1.35;
}

.ehr-group-meta {
  font-size: var(--ehr-fs-sub);
  font-weight: 600;
  color: var(--ehr-ink-2);
  white-space: nowrap;
}

.ehr-ch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ehr-s-4);
}

.ehr-ch-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-5);
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.ehr-ch-card:hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-surface-hover);
}

.ehr-ch-card.learning {
  border-color: var(--ehr-warn-border);
}

.ehr-ch-card.solid {
  border-color: var(--ehr-ok-border);
}

.ehr-ch-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-ch-no {
  font-size: var(--ehr-fs-caption);
  font-weight: 700;
  color: var(--ehr-ink-2);
  white-space: nowrap;
}

.ehr-ch-stars {
  font-size: var(--ehr-fs-caption);
  margin-right: auto;
}

.ehr-ch-title {
  position: static !important;
  margin: 0 !important;
  padding: 0 !important;
  font-size: var(--ehr-fs-title-sm);
  font-weight: 700;
  line-height: 1.4;
}

.ehr-ch-link {
  color: var(--ehr-ink) !important;
  text-decoration: none !important;
}

.ehr-ch-link::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: var(--ehr-r-md);
}

.ehr-ch-link:hover {
  color: var(--ehr-brand) !important;
  text-decoration: underline !important;
  text-underline-offset: 3px;
}

.ehr-ch-change {
  margin: 0 !important;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ehr-s-1);
  font-size: var(--ehr-fs-caption);
  line-height: 1.55;
  color: var(--ehr-ink-2);
}

.ehr-ch-change-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ehr-ch-foot {
  margin-top: auto;
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  font-size: var(--ehr-fs-caption);
  color: var(--ehr-ink-2);
}

.ehr-ch-score {
  font-weight: 700;
  color: var(--ehr-ok);
}

.ehr-ch-score.pending {
  font-weight: 500;
  color: var(--ehr-ink-3);
}

@media (max-width: 45em) {
  .ehr-catalog-toolbar {
    padding: var(--ehr-s-4);
  }

  .ehr-ch-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
