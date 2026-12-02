<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import {
  chapters,
  chapterLink,
  orderedParts,
  partAnchorId,
  subjectLink,
  subjects,
  type Chapter,
  type HrOrderMode,
  type Subject
} from '../../data/chapters'
import { getProgress, loadState, state } from '../store'
import { DEFAULT_STATUS, STATUS_LABEL, bestScoreTotal, type Status } from '../study-state'
import {
  buildCatalogHref,
  parseCatalogFilter,
  pushCatalogFilter,
  routeSearch,
  syncRouteSearch,
  type CatalogFilter
} from '../navigation'

const props = defineProps<{ subject: Subject }>()

const mounted = ref(false)
const hrOrder = ref<HrOrderMode>('recommended')

onMounted(() => {
  loadState()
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
  buildCatalogHref(withBase(subjectLink(otherSubject.value)), activeFilter.value)
)

function statusOf(c: Chapter): Status {
  if (!mounted.value) return DEFAULT_STATUS
  return getProgress(c.id).status
}

function matchesFilter(c: Chapter, filter: CatalogFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'star5') return c.stars === 5
  if (filter === 'changed') return c.majorChange2026
  const st = statusOf(c)
  return st === 'todo' || st === 'learning'
}

const subjectChapters = computed(() => chapters.filter((c) => c.subject === props.subject))

const filterCounts = computed(() => {
  const list = subjectChapters.value
  let star5 = 0
  let changed = 0
  let todo = 0
  let done = 0
  for (const c of list) {
    if (c.stars === 5) star5++
    if (c.majorChange2026) changed++
    const st = statusOf(c)
    if (st === 'todo' || st === 'learning') todo++
    if (st === 'done' || st === 'solid') done++
  }
  return { all: list.length, star5, changed, todo, done }
})

const filterOptions: { key: CatalogFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'star5', label: '五星高频' },
  { key: 'changed', label: '2026 变动' },
  { key: 'todo', label: '未完成' }
]

const groups = computed(() => {
  const partList = orderedParts(props.subject, props.subject === 'hr' ? hrOrder.value : 'book')
  return partList
    .map((p) => {
      const partChapters = chapters.filter((c) => c.part === p.key)
      const doneInPart = partChapters.filter((c) => {
        const s = statusOf(c)
        return s === 'done' || s === 'solid'
      }).length
      const matched = partChapters
        .filter((c) => matchesFilter(c, activeFilter.value))
        .map((c) => ({
          chapter: c,
          link: withBase(chapterLink(c)),
          status: statusOf(c),
          quiz: mounted.value ? state.quiz[c.id] : undefined
        }))
      return {
        part: p,
        total: partChapters.length,
        doneCount: doneInPart,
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
    <!-- 顶部控制栏：筛选 + 排序 + 跨科入口 -->
    <div class="ehr-catalog-toolbar">
      <div class="ehr-catalog-summary">
        <span class="ehr-catalog-count ehr-num">
          共 {{ filterCounts.all }} 章，已完成 {{ filterCounts.done }} 章
        </span>
        <a :href="otherSubjectHref" class="ehr-text-action ehr-cross-subject">
          切换至{{ subjects[otherSubject].short }}目录
          <span v-if="activeFilter !== 'all'" class="ehr-cross-note">（保留当前筛选）</span>
        </a>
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
            <span class="ehr-filter-num">{{ filterCounts[opt.key] }}</span>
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
            教材章序（1 至 19）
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
            <span :class="['ehr-status', row.status]">{{ STATUS_LABEL[row.status] }}</span>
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

.ehr-catalog-count {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ehr-ink);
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

.ehr-filter-group,
.ehr-order-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
}

.ehr-filter-btn,
.ehr-order-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--ehr-s-2);
  min-block-size: 38px;
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
  border: 1.5px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.ehr-filter-btn:hover,
.ehr-order-btn:hover {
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
  font-size: 12px;
  opacity: 0.9;
}

.ehr-order-btn {
  border-radius: var(--ehr-r-sm);
  background-color: var(--ehr-surface-subtle);
}

.ehr-order-btn[aria-pressed="true"] {
  background-color: var(--ehr-brand-soft);
  border-color: var(--ehr-brand);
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
  font-size: 17px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-empty-desc {
  margin: 0 0 var(--ehr-s-5);
  font-size: 14px;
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
  font-size: 19px;
  font-weight: 700;
  color: var(--ehr-ink);
  line-height: 1.35;
}

.ehr-group-meta {
  font-size: 13.5px;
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
  font-size: 13px;
  font-weight: 700;
  color: var(--ehr-ink-2);
  white-space: nowrap;
}

.ehr-ch-stars {
  font-size: 13px;
  margin-right: auto;
}

.ehr-ch-title {
  position: static !important;
  margin: 0 !important;
  padding: 0 !important;
  font-size: 16.5px;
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
  font-size: 13px;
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
  font-size: 13px;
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

@media (max-width: 680px) {
  .ehr-catalog-toolbar {
    padding: var(--ehr-s-4);
  }

  .ehr-ch-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
