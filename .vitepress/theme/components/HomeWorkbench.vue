<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import {
  chapters,
  chapterLink,
  orderedParts,
  partOf,
  subjects,
  type Chapter,
  type Subject
} from '../../data/chapters'
import { DEFAULT_EXAM_DATE, phases } from '../../data/plan'
import {
  STATUS_LABEL,
  getProgress,
  loadState,
  state,
  stateVersion,
  today,
  toggleReview
} from '../store'
import {
  calcDaysLeft,
  collectDueReviews,
  evaluatePhase,
  evaluatePlanOverall,
  selectNextMissionChapter,
  type DueReviewItem
} from '../study'
import { openExamDateDialog } from '../dialog'
import { buildCatalogHref } from '../navigation'
import LegalQuickDialog from './LegalQuickDialog.vue'
import ProgressIO from './ProgressIO.vue'

const mounted = ref(false)
const legalDialogRef = ref<InstanceType<typeof LegalQuickDialog> | null>(null)
const nowDate = ref('')
const sessionReviewedKeys = ref(new Set<string>())
let midnightTimer: number | undefined
const liveNotice = ref('')

// 科学通关路径选项卡（手动激活 roving tabindex 模式）
const pathTabs: { key: Subject; label: string; scope: string }[] = [
  { key: 'hr', label: '人力实务', scope: '（3 站 19 章）' },
  { key: 'econ', label: '经济基础', scope: '（6 板块 37 章）' }
]
const activePathSubject = ref<Subject>('hr')
const focusedPathSubject = ref<Subject>('hr')
const tabButtonRefs = ref<Record<Subject, HTMLButtonElement | null>>({
  hr: null,
  econ: null
})

const HR_PART_GUIDE: Record<string, string> = {
  'hr-2': '先学专业理论搭起知识主干，覆盖组织激励、领导行为与劳动力市场，理解原理后再记法规更省力。',
  'hr-3': '主攻核心案例高分板块，覆盖战略、甄选、绩效、薪酬与培训实务，是实务科目重要得分来源。',
  'hr-1': '集中攻克劳动合同、社保体系、仲裁时效与人才政策，配合法条数字速查考前反复巩固。'
}

const ECON_PART_GUIDE: Record<string, string> = {
  'econ-1': '供求弹性、市场结构与宏观增长核心原理，夯实全书经济学基础。',
  'econ-2': '财政收支、税制与预算管理，重点关注 2026 版增值税与财税新规。',
  'econ-3': '货币供求、央行工具、商业银行与金融监管，概念脉络清晰。',
  'econ-4': '描述统计、抽样、回归与时间序列，抓住高频指标和核心公式。',
  'econ-5': '会计要素、借贷记账、三大报表与财务比率分析，重在理解勾稽关系。',
  'econ-6': '物权、合同与新《公司法》核心数字，考前结合法条速记提分快。'
}

// 默认首章（人力第 7 章）用于 SSR 与客户端水合首帧，确保零水合不匹配
const defaultStartChapter: Chapter = chapters.find((c) => c.id === 'hr-07') ?? chapters[0]

function refreshDate() {
  const now = new Date()
  nowDate.value = today(now)
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  window.clearTimeout(midnightTimer)
  midnightTimer = window.setTimeout(refreshDate, nextMidnight.getTime() - now.getTime())
}

onMounted(() => {
  loadState()
  refreshDate()
  document.addEventListener('visibilitychange', refreshDate)
  window.addEventListener('focus', refreshDate)
  mounted.value = true
})

onBeforeUnmount(() => {
  window.clearTimeout(midnightTimer)
  document.removeEventListener('visibilitychange', refreshDate)
  window.removeEventListener('focus', refreshDate)
})

watch(stateVersion, () => {
  sessionReviewedKeys.value.clear()
})

const examDate = computed(() => (mounted.value && state.examDate ? state.examDate : DEFAULT_EXAM_DATE))
const isEstimatedExamDate = computed(() => !mounted.value || !state.examDate)
const daysLeft = computed(() => (mounted.value ? calcDaysLeft(state.examDate) : null))

const missionChapter = computed<Chapter | null>(() => {
  if (!mounted.value) return defaultStartChapter
  return selectNextMissionChapter(getProgress)
})

const missionProgress = computed(() => {
  if (!mounted.value || !missionChapter.value) {
    return { status: 'todo' as const, reviews: [false, false, false] }
  }
  return getProgress(missionChapter.value.id)
})

const missionQuiz = computed(() => {
  if (!mounted.value || !missionChapter.value) return undefined
  return state.quiz[missionChapter.value.id]
})

const missionPartName = computed(() => {
  if (!missionChapter.value) return ''
  return partOf(missionChapter.value).name
})

const missionHref = computed(() =>
  missionChapter.value ? withBase(chapterLink(missionChapter.value)) : withBase('/03-practice/mistakes/')
)

const missionQuizHref = computed(() =>
  missionChapter.value ? `${withBase(chapterLink(missionChapter.value))}#自测题` : withBase('/04-cheat-sheets/')
)

const totalDoneCount = computed(() => {
  if (!mounted.value) return 0
  let n = 0
  for (const c of chapters) {
    const s = getProgress(c.id).status
    if (s === 'done' || s === 'solid') n++
  }
  return n
})

const totalSolidCount = computed(() => {
  if (!mounted.value) return 0
  let n = 0
  for (const c of chapters) {
    if (getProgress(c.id).status === 'solid') n++
  }
  return n
})

const totalDonePct = computed(() => Math.round((totalDoneCount.value / chapters.length) * 100))
const mistakeCount = computed(() => (mounted.value ? Object.keys(state.mistakes).length : 0))

const sessionDueItems = computed(() =>
  nowDate.value ? collectDueReviews(nowDate.value, getProgress, sessionReviewedKeys.value) : []
)
const pendingDueCount = computed(() => sessionDueItems.value.filter((item) => !isItemReviewed(item)).length)

function chapterStatus(c: Chapter) {
  if (!mounted.value) return 'todo' as const
  return getProgress(c.id).status
}

function buildSubjectStages(subject: Subject) {
  const partList = orderedParts(subject, subject === 'hr' ? 'recommended' : 'book')
  const guideMap = subject === 'hr' ? HR_PART_GUIDE : ECON_PART_GUIDE
  const dir = subjects[subject].dir
  return partList.map((p, idx) => {
    const list = chapters.filter((c) => c.part === p.key)
    const done = list.filter((c) => {
      const s = chapterStatus(c)
      return s === 'done' || s === 'solid'
    }).length
    const firstNo = list[0]?.no ?? 0
    const lastNo = list[list.length - 1]?.no ?? 0
    return {
      part: p,
      orderLabel: subject === 'hr' ? `第 ${idx + 1} 站` : `板块 ${idx + 1}`,
      rangeLabel: `第 ${firstNo} 至 ${lastNo} 章`,
      guide: guideMap[p.key] ?? '',
      done,
      total: list.length,
      isCurrent: mounted.value && missionChapter.value?.part === p.key,
      catalogHref: withBase(`/${dir}/#part-${p.key}`),
      items: list.map((c) => ({
        chapter: c,
        status: chapterStatus(c),
        href: withBase(chapterLink(c))
      }))
    }
  })
}

const hrStages = computed(() => buildSubjectStages('hr'))
const econStages = computed(() => buildSubjectStages('econ'))

// 工具卡随当前路径区所选科目联动
const activeSubjectInfo = computed(() => subjects[activePathSubject.value])
const activeChangedCount = computed(
  () => chapters.filter((c) => c.subject === activePathSubject.value && c.majorChange2026).length
)
const activeStar5Count = computed(
  () => chapters.filter((c) => c.subject === activePathSubject.value && c.stars === 5).length
)
const activeChangedHref = computed(() =>
  buildCatalogHref(withBase(`/${activeSubjectInfo.value.dir}/`), 'changed')
)
const activeStar5Href = computed(() =>
  buildCatalogHref(withBase(`/${activeSubjectInfo.value.dir}/`), 'star5')
)

// 五阶段备考路线状态
const planOverall = computed(() => evaluatePlanOverall(phases, nowDate.value))
const phaseRows = computed(() =>
  phases.map((p, idx) => {
    const res = evaluatePhase(p, nowDate.value)
    let stateLabel = '待开始'
    if (res.state === 'past') stateLabel = '已结束'
    else if (res.state === 'current') stateLabel = `进行中 ${res.pct}%`
    else if (planOverall.value.status === 'pre-start' && idx === 0) stateLabel = '即将开启'
    return {
      ...p,
      index: idx + 1,
      state: res.state,
      pct: res.pct,
      stateLabel
    }
  })
)

function isItemReviewed(item: DueReviewItem): boolean {
  return !!getProgress(item.chapterId).reviews[item.reviewIndex]
}

function onToggleDueItem(item: DueReviewItem) {
  refreshDate()
  toggleReview(item.chapterId, item.reviewIndex)
  const doneNow = isItemReviewed(item)
  if (doneNow) sessionReviewedKeys.value.add(item.key)
  else sessionReviewedKeys.value.delete(item.key)
  const left = pendingDueCount.value
  liveNotice.value = doneNow
    ? `已完成第 ${item.chapter.no} 章 ${item.chapter.title} 的 D+${item.reviewDay} 复习打卡，当前待复习 ${left} 项。`
    : `已撤销第 ${item.chapter.no} 章 ${item.chapter.title} 的 D+${item.reviewDay} 复习打卡，当前待复习 ${left} 项。`
}

function setTabRef(key: Subject, el: unknown) {
  tabButtonRefs.value[key] = el as HTMLButtonElement | null
}

function activateTab(key: Subject) {
  activePathSubject.value = key
  focusedPathSubject.value = key
}

function focusTabByIndex(nextIdx: number) {
  const target = pathTabs[(nextIdx + pathTabs.length) % pathTabs.length]
  focusedPathSubject.value = target.key
  tabButtonRefs.value[target.key]?.focus()
}

function onTabKeydown(e: KeyboardEvent, idx: number, key: Subject) {
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    focusTabByIndex(idx + 1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    focusTabByIndex(idx - 1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    focusTabByIndex(0)
  } else if (e.key === 'End') {
    e.preventDefault()
    focusTabByIndex(pathTabs.length - 1)
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    activateTab(key)
  }
}

function onTablistFocusout(e: FocusEvent) {
  const listEl = e.currentTarget as HTMLElement | null
  const nextTarget = e.relatedTarget as Node | null
  if (listEl && (!nextTarget || !listEl.contains(nextTarget))) {
    focusedPathSubject.value = activePathSubject.value
  }
}

function onOpenExamDate(e: Event) {
  openExamDateDialog(e.currentTarget as HTMLElement | null)
}

function onOpenLegalQuick(e: Event) {
  legalDialogRef.value?.open(e.currentTarget as HTMLElement | null)
}
</script>

<template>
  <main class="ehr-home">
    <!-- 第一屏：非对称今日学习行动舱 -->
    <section class="ehr-hero-grid" aria-label="今日学习行动舱">
      <article class="ehr-mission-card" aria-label="下一站学习任务">
        <div class="ehr-mission-body">
          <template v-if="missionChapter">
            <h1 class="ehr-mission-title">
              第 {{ missionChapter.no }} 章 {{ missionChapter.title }}
            </h1>

            <div class="ehr-mission-meta">
              <span class="ehr-tag">{{ subjects[missionChapter.subject].short }}</span>
              <span :class="['ehr-status', missionProgress.status]">
                {{ STATUS_LABEL[missionProgress.status] }}
              </span>
              <span
                class="ehr-stars"
                role="img"
                :aria-label="`考频重要度 ${missionChapter.stars} 星，满分 5 星`"
              >
                <span aria-hidden="true">{{ '★'.repeat(missionChapter.stars) }}{{ '☆'.repeat(5 - missionChapter.stars) }}</span>
              </span>
              <span v-if="missionChapter.majorChange2026" class="ehr-tag warn">2026 重点变动</span>
            </div>

            <p class="ehr-mission-lede">
              <template v-if="missionProgress.status === 'learning'">
                正在精读{{ missionPartName }}（共 {{ missionChapter.sections.length }} 节）。继续完成剩余考点，再做随堂自测巩固记忆。
              </template>
              <template v-else>
                下一站进入{{ missionPartName }}（共 {{ missionChapter.sections.length }} 节）。按两科推荐章序交替推进，首次学习后自动安排间隔复习。
              </template>
            </p>

            <div class="ehr-mission-progress">
              <div class="ehr-progress-track" aria-hidden="true">
                <span class="ehr-progress-fill" :style="{ width: `${totalDonePct}%` }" />
              </div>
              <span class="ehr-num">一轮完成 {{ totalDoneCount }} / {{ chapters.length }} 章</span>
              <span v-if="missionQuiz" class="ehr-mission-best ehr-num">
                本章最佳 {{ missionQuiz.best }}/{{ missionQuiz.total }}
              </span>
            </div>

            <div class="ehr-mission-actions">
              <a :href="missionHref" class="ehr-btn-primary">
                {{ missionProgress.status === 'learning' ? '继续阅读本章讲义' : '开始学习本章讲义' }}
              </a>
              <a :href="missionQuizHref" class="ehr-btn-outline">去做本章自测</a>
            </div>
          </template>

          <template v-else>
            <h1 class="ehr-mission-title">两科 56 章一轮学习已全部完成</h1>

            <div class="ehr-mission-meta">
              <span class="ehr-tag ok">一轮通关</span>
              <span class="ehr-tag ghost ehr-num">已巩固 {{ totalSolidCount }} / {{ chapters.length }} 章</span>
            </div>

            <p class="ehr-mission-lede">
              全部 56 章均已标记为「一轮完成」或「已巩固」。现阶段建议通过错题本清零薄弱考点，或结合速查页做考前高频复盘。
            </p>

            <div class="ehr-mission-progress">
              <div class="ehr-progress-track" aria-hidden="true">
                <span class="ehr-progress-fill complete" style="width: 100%" />
              </div>
              <span class="ehr-num">56 / 56 章已完成</span>
            </div>

            <div class="ehr-mission-actions">
              <a
                :href="withBase(mistakeCount > 0 ? '/03-practice/mistakes/' : '/04-cheat-sheets/')"
                class="ehr-btn-primary"
              >
                {{ mistakeCount > 0 ? `进入错题本重做（${mistakeCount} 题）` : '打开冲刺速查总览' }}
              </a>
              <a
                :href="withBase(mistakeCount > 0 ? '/04-cheat-sheets/' : '/03-practice/mistakes/')"
                class="ehr-btn-outline"
              >
                {{ mistakeCount > 0 ? '打开冲刺速查总览' : '查看错题本' }}
              </a>
            </div>
          </template>
        </div>

        <div class="ehr-mission-art" aria-hidden="true">
          <img
            :src="withBase('/images/hero-equilibrium.jpg')"
            alt=""
            width="1200"
            height="896"
            fetchpriority="high"
            decoding="async"
          />
        </div>
      </article>

      <!-- 右侧：今日到期复习（D+2 / D+7 / D+21） -->
      <section class="ehr-review-panel" aria-labelledby="ehr-review-heading">
        <div class="ehr-review-head">
          <h2 id="ehr-review-heading">今日到期复习</h2>
          <span
            class="ehr-review-chip ehr-num"
            :class="{ clear: mounted && pendingDueCount === 0 }"
          >
            {{ !mounted ? '加载中' : pendingDueCount > 0 ? `待复习 ${pendingDueCount} 项` : '今日已清零' }}
          </span>
        </div>

        <p class="ehr-sr-only" aria-live="polite">{{ liveNotice }}</p>

        <div v-if="!mounted" class="ehr-review-empty">
          <p>正在读取本地间隔复习日程（D+2 / D+7 / D+21）。</p>
        </div>

        <div v-else-if="sessionDueItems.length === 0" class="ehr-review-empty">
          <p class="ehr-review-empty-title">今天暂无到期复习任务</p>
          <p class="ehr-review-empty-desc">
            进入任意章节讲义并将状态设为「学习中」后，系统会按首学日期自动安排 D+2、D+7、D+21 间隔复习提醒。
          </p>
        </div>

        <ul v-else class="ehr-due-list" aria-label="到期与逾期复习节点列表">
          <li
            v-for="item in sessionDueItems"
            :key="item.key"
            class="ehr-due-row"
            :class="{ done: isItemReviewed(item) }"
          >
            <label :for="`ehr-due-${item.chapterId}-${item.reviewIndex}`" class="ehr-due-check-cell">
              <input
                :id="`ehr-due-${item.chapterId}-${item.reviewIndex}`"
                type="checkbox"
                class="ehr-due-checkbox"
                :checked="isItemReviewed(item)"
                :aria-label="`${isItemReviewed(item) ? '撤销' : '完成'} ${item.subjectShort} 第 ${item.chapter.no} 章 ${item.chapter.title} D+${item.reviewDay} 复习打卡`"
                @change="onToggleDueItem(item)"
              />
            </label>
            <div class="ehr-due-info">
              <a :href="withBase(chapterLink(item.chapter))" class="ehr-due-link">
                第 {{ item.chapter.no }} 章 {{ item.chapter.title }}
              </a>
              <span class="ehr-due-sub ehr-num">
                {{ item.subjectShort }}
                <template v-if="isItemReviewed(item)">　本次已打卡，再次勾选可撤销</template>
                <template v-else-if="item.overdueDays > 0">　已逾期 {{ item.overdueDays }} 天（{{ item.dueDate }}）</template>
                <template v-else>　今日到期（{{ item.dueDate }}）</template>
              </span>
            </div>
            <span class="ehr-due-cycle ehr-num">
              {{ isItemReviewed(item) ? '已复习' : `D+${item.reviewDay}` }}
            </span>
          </li>
        </ul>

        <div class="ehr-review-foot">
          <button
            type="button"
            class="ehr-foot-action ehr-num"
            @click="onOpenExamDate"
          >
            目标日 {{ examDate }}（距考 {{ daysLeft !== null ? daysLeft : '—' }} 天）
          </button>
          <a :href="withBase('/03-practice/mistakes/')" class="ehr-foot-link ehr-num">
            错题本 {{ mistakeCount }} 题
          </a>
        </div>
      </section>
    </section>

    <!-- 第二区块：科学通关路径（立于薄雾画布上，无外框套娃） -->
    <section class="ehr-section-block" aria-labelledby="ehr-path-heading">
      <div class="ehr-section-top">
        <div>
          <h2 id="ehr-path-heading">科学通关路径</h2>
          <p>按推荐备考节奏推进人力实务三站，与经济基础六大板块交替打通 56 章。</p>
        </div>

        <div
          class="ehr-tablist"
          role="tablist"
          aria-label="切换备考科目通关路径"
          @focusout="onTablistFocusout"
        >
          <button
            v-for="(tab, idx) in pathTabs"
            :key="tab.key"
            :id="`ehr-path-tab-${tab.key}`"
            :ref="(el) => setTabRef(tab.key, el)"
            type="button"
            role="tab"
            class="ehr-tab"
            :aria-selected="activePathSubject === tab.key"
            :aria-controls="`ehr-path-panel-${tab.key}`"
            :tabindex="focusedPathSubject === tab.key ? 0 : -1"
            @click="activateTab(tab.key)"
            @keydown="onTabKeydown($event, idx, tab.key)"
          >
            {{ tab.label }}<span class="ehr-tab-scope">{{ tab.scope }}</span>
          </button>
        </div>
      </div>

      <!-- 人力实务三站面板 -->
      <div
        id="ehr-path-panel-hr"
        role="tabpanel"
        aria-labelledby="ehr-path-tab-hr"
        :hidden="activePathSubject !== 'hr'"
      >
        <div class="ehr-stage-track">
          <article
            v-for="stage in hrStages"
            :key="stage.part.key"
            class="ehr-stage-card"
            :class="{ current: stage.isCurrent }"
          >
            <div class="ehr-stage-meta">
              <span class="ehr-stage-order">{{ stage.orderLabel }}</span>
              <span class="ehr-stage-count ehr-num">已完成 {{ stage.done }} / {{ stage.total }} 章</span>
            </div>

            <h3>{{ stage.part.name }}</h3>
            <p class="ehr-stage-guide">{{ stage.guide }}</p>

            <div class="ehr-node-dots" :aria-label="`${stage.part.name}章节快捷入口`">
              <a
                v-for="it in stage.items"
                :key="it.chapter.id"
                :href="it.href"
                class="ehr-ch-node ehr-num"
                :class="[it.status]"
                :title="`第 ${it.chapter.no} 章 ${it.chapter.title}（${STATUS_LABEL[it.status]}）`"
                :aria-label="`第 ${it.chapter.no} 章 ${it.chapter.title}，当前状态：${STATUS_LABEL[it.status]}`"
              >
                {{ it.chapter.no }}
              </a>
            </div>

            <div class="ehr-stage-foot">
              <span class="ehr-stage-range ehr-num">{{ stage.rangeLabel }}</span>
              <a :href="stage.catalogHref" class="ehr-text-action">进入本部分目录</a>
            </div>
          </article>
        </div>
      </div>

      <!-- 经济基础六板块面板 -->
      <div
        id="ehr-path-panel-econ"
        role="tabpanel"
        aria-labelledby="ehr-path-tab-econ"
        :hidden="activePathSubject !== 'econ'"
      >
        <div class="ehr-stage-track">
          <article
            v-for="stage in econStages"
            :key="stage.part.key"
            class="ehr-stage-card"
            :class="{ current: stage.isCurrent }"
          >
            <div class="ehr-stage-meta">
              <span class="ehr-stage-order">{{ stage.orderLabel }}</span>
              <span class="ehr-stage-count ehr-num">已完成 {{ stage.done }} / {{ stage.total }} 章</span>
            </div>

            <h3>{{ stage.part.name }}</h3>
            <p class="ehr-stage-guide">{{ stage.guide }}</p>

            <div class="ehr-node-dots" :aria-label="`${stage.part.name}章节快捷入口`">
              <a
                v-for="it in stage.items"
                :key="it.chapter.id"
                :href="it.href"
                class="ehr-ch-node ehr-num"
                :class="[it.status]"
                :title="`第 ${it.chapter.no} 章 ${it.chapter.title}（${STATUS_LABEL[it.status]}）`"
                :aria-label="`第 ${it.chapter.no} 章 ${it.chapter.title}，当前状态：${STATUS_LABEL[it.status]}`"
              >
                {{ it.chapter.no }}
              </a>
            </div>

            <div class="ehr-stage-foot">
              <span class="ehr-stage-range ehr-num">{{ stage.rangeLabel }}</span>
              <a :href="stage.catalogHref" class="ehr-text-action">进入本板块目录</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 第三区块：四张无外框高频备考工具卡 -->
    <section class="ehr-section-block" aria-labelledby="ehr-tools-heading">
      <div class="ehr-section-top">
        <div>
          <h2 id="ehr-tools-heading">高频备考工具</h2>
          <p>筛选入口默认与上方路径区所选科目（{{ activeSubjectInfo.short }}）联动，进入目录后可随时切换另一科目。</p>
        </div>
      </div>

      <div class="ehr-tools-grid">
        <article class="ehr-tool-card">
          <h3>法条数字速记</h3>
          <p>劳动合同、医疗期、工伤、仲裁、新《公司法》与财税硬性数字随手速查。</p>
          <div class="ehr-tool-foot">
            <button type="button" class="ehr-tool-action" @click="onOpenLegalQuick">
              打开法条速览
            </button>
          </div>
        </article>

        <article class="ehr-tool-card">
          <h3>2026 变动聚焦</h3>
          <p class="ehr-num">
            {{ activeSubjectInfo.short }}共标记 {{ activeChangedCount }} 章重点变动，直达当年高频命题热点。
          </p>
          <div class="ehr-tool-foot">
            <a :href="activeChangedHref" class="ehr-tool-action ehr-num">
              筛选 {{ activeChangedCount }} 章变动
            </a>
          </div>
        </article>

        <article class="ehr-tool-card">
          <h3>我的错题本</h3>
          <p class="ehr-num">
            当前累计待消灭错题 {{ mistakeCount }} 题，在错题本连续答对 2 次后自动移出。
          </p>
          <div class="ehr-tool-foot">
            <a
              :href="withBase('/03-practice/mistakes/')"
              class="ehr-tool-action ehr-num"
              :class="{ alert: mistakeCount > 0 }"
            >
              {{ mistakeCount > 0 ? `重做 ${mistakeCount} 道错题` : '查看错题本' }}
            </a>
          </div>
        </article>

        <article class="ehr-tool-card">
          <h3>五星高频冲刺</h3>
          <p class="ehr-num">
            {{ activeSubjectInfo.short }}核心必考 {{ activeStar5Count }} 章，考前冲刺优先覆盖高分值模块。
          </p>
          <div class="ehr-tool-foot">
            <a :href="activeStar5Href" class="ehr-tool-action ehr-num">
              筛选 {{ activeStar5Count }} 章高频
            </a>
          </div>
        </article>
      </div>

      <!-- 五阶段备考路线（顶部分隔线，无外框套娃） -->
      <div class="ehr-phase-bar" aria-labelledby="ehr-phase-heading">
        <div class="ehr-phase-head">
          <div class="ehr-phase-title-row">
            <h2 id="ehr-phase-heading">五阶段备考路线</h2>
            <span
              v-if="mounted"
              class="ehr-tag"
              :class="{
                warn: planOverall.status === 'pre-start',
                ghost: planOverall.status === 'ended'
              }"
            >
              <template v-if="planOverall.status === 'pre-start'">
                计划尚未开始（{{ planOverall.firstStart }} 启动）
              </template>
              <template v-else-if="planOverall.status === 'in-progress'">
                进行中：阶段 {{ planOverall.currentIndex + 1 }}
              </template>
              <template v-else>
                既定阶段周期已结束
              </template>
            </span>
          </div>

          <div class="ehr-phase-links ehr-num">
            <span>目标考试日 {{ examDate }}<template v-if="isEstimatedExamDate">（暂估）</template></span>
            <button type="button" class="ehr-text-action" @click="onOpenExamDate">调整日期</button>
            <a :href="withBase('/docs/study-plan')" class="ehr-text-action">完整计划看板</a>
          </div>
        </div>

        <ol class="ehr-phase-list">
          <li
            v-for="p in phaseRows"
            :key="p.key"
            class="ehr-phase-item"
            :class="[p.state]"
          >
            <div class="ehr-phase-item-top">
              <span class="ehr-phase-no ehr-num">阶段 {{ p.index }}</span>
              <span class="ehr-phase-state ehr-num">{{ p.stateLabel }}</span>
            </div>
            <strong class="ehr-phase-name">{{ p.name }}</strong>
            <span class="ehr-phase-dates ehr-num">{{ p.start }} 至 {{ p.end }}</span>
          </li>
        </ol>
      </div>
    </section>

    <!-- 底部：本地进度备份与恢复 -->
    <section aria-label="本地学习进度备份">
      <ProgressIO />
    </section>

    <LegalQuickDialog ref="legalDialogRef" />
  </main>
</template>

<style scoped>
.ehr-home {
  max-width: 1180px;
  margin: 0 auto;
  padding: var(--ehr-s-7) var(--ehr-s-6) var(--ehr-s-12);
}

.ehr-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 0.85fr);
  gap: var(--ehr-s-6);
  align-items: stretch;
  margin-bottom: var(--ehr-s-10);
}

.ehr-hero-grid > *,
.ehr-mission-card > *,
.ehr-stage-track > *,
.ehr-tools-grid > * {
  min-width: 0;
}

/* 左侧主任务卡：单层边线，无边框+宽影双叠 */
.ehr-mission-card {
  position: relative;
  background-color: var(--ehr-surface-mission);
  color: var(--ehr-ink);
  border: 1px solid var(--ehr-border-mission);
  border-radius: var(--ehr-r-lg);
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: stretch;
  min-height: 332px;
}

.ehr-mission-body {
  padding: var(--ehr-s-8) var(--ehr-s-4) var(--ehr-s-8) var(--ehr-s-8);
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  z-index: 2;
}

.ehr-mission-title {
  margin: 0 0 var(--ehr-s-3);
  font-family: var(--ehr-font-display);
  font-size: clamp(24px, 2.2vw, 30px);
  font-weight: 700;
  line-height: 1.3;
  color: var(--ehr-ink);
  text-wrap: balance;
  overflow-wrap: break-word;
}

.ehr-mission-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
  margin-bottom: var(--ehr-s-4);
}

.ehr-mission-lede {
  margin: 0 0 var(--ehr-s-5);
  font-size: 15px;
  line-height: 1.7;
  color: var(--ehr-ink-2);
  max-width: 44ch;
  text-wrap: pretty;
}

.ehr-mission-progress {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  margin-bottom: var(--ehr-s-6);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-progress-track {
  flex: 1 1 120px;
  max-width: 176px;
  height: 8px;
  border-radius: 4px;
  background-color: var(--ehr-brand-track);
  overflow: hidden;
}

.ehr-progress-fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  background-color: var(--ehr-brand);
}

.ehr-progress-fill.complete {
  background-color: var(--ehr-ok);
}

.ehr-mission-best {
  color: var(--ehr-ok);
}

.ehr-mission-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
}

.ehr-mission-art {
  position: relative;
  height: 100%;
  min-height: 260px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background-color: var(--ehr-surface-mission);
}

.ehr-mission-art::before {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--ehr-hero-fade);
  pointer-events: none;
  z-index: 1;
}

.ehr-mission-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 62% center;
  display: block;
}

:global(.dark) .ehr-mission-art img {
  opacity: 0.82;
  filter: brightness(0.78) contrast(1.08);
}

/* 右侧：今日到期复习卡（纯白面 + 1px 细边 + 轻影） */
.ehr-review-panel {
  background-color: var(--ehr-surface);
  color: var(--ehr-ink);
  border: 1px solid var(--ehr-border);
  box-shadow: var(--ehr-shadow-card);
  border-radius: var(--ehr-r-lg);
  padding: var(--ehr-s-6);
  display: flex;
  flex-direction: column;
  min-height: 332px;
}

.ehr-review-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  margin-bottom: var(--ehr-s-3);
}

.ehr-review-head h2 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: 18px;
  font-weight: 700;
  color: var(--ehr-ink);
  text-wrap: balance;
}

.ehr-review-chip {
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
  font-size: 12.5px;
  font-weight: 700;
  background-color: var(--ehr-warn-soft);
  color: var(--ehr-warn);
  white-space: nowrap;
}

.ehr-review-chip.clear {
  background-color: var(--ehr-ok-soft);
  color: var(--ehr-ok);
}

.ehr-review-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: var(--ehr-s-5) var(--ehr-s-2);
  color: var(--ehr-ink-2);
  font-size: 14px;
  line-height: 1.7;
}

.ehr-review-empty-title {
  margin: 0 0 var(--ehr-s-2);
  font-size: 15px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-review-empty-desc {
  margin: 0;
  color: var(--ehr-ink-2);
}

.ehr-due-list {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1;
  max-height: 296px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.ehr-due-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--ehr-s-3);
  padding: var(--ehr-s-3) var(--ehr-s-2);
  border-top: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-sm);
  transition: background-color 0.15s ease;
}

.ehr-due-row:first-child {
  border-top: none;
}

.ehr-due-row:hover {
  background-color: var(--ehr-surface-hover);
}

.ehr-due-check-cell {
  display: inline-grid;
  place-items: center;
  padding-top: 2px;
  cursor: pointer;
}

.ehr-due-checkbox {
  width: 20px;
  height: 20px;
  margin: 0;
  cursor: pointer;
  flex-shrink: 0;
  accent-color: var(--ehr-ok);
}

.ehr-due-info {
  min-width: 0;
}

.ehr-due-link {
  display: block;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ehr-ink);
  line-height: 1.45;
  text-decoration: none;
  overflow-wrap: break-word;
}

.ehr-due-link:hover {
  color: var(--ehr-brand);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.ehr-due-row.done .ehr-due-link {
  text-decoration: line-through;
  color: var(--ehr-ink-3);
}

.ehr-due-sub {
  display: block;
  margin-top: 2px;
  font-size: 12.5px;
  color: var(--ehr-ink-3);
  line-height: 1.45;
}

.ehr-due-cycle {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ehr-warn);
  white-space: nowrap;
  padding-top: 2px;
}

.ehr-due-row.done .ehr-due-cycle {
  color: var(--ehr-ok);
}

.ehr-review-foot {
  margin-top: var(--ehr-s-4);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
}

.ehr-foot-action,
.ehr-foot-link {
  background: transparent;
  border: none;
  padding: var(--ehr-s-1) var(--ehr-s-2);
  min-block-size: 36px;
  border-radius: var(--ehr-r-sm);
  font-size: 13px;
  font-weight: 600;
  color: var(--ehr-brand);
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.ehr-foot-action:hover,
.ehr-foot-link:hover {
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand-deep);
}

/* 第二区块：科学通关路径（立于画布上，无外层白框） */
.ehr-section-block {
  margin-bottom: var(--ehr-s-10);
}

.ehr-section-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--ehr-s-4);
  margin-bottom: var(--ehr-s-5);
}

.ehr-section-top h2 {
  margin: 0 0 var(--ehr-s-1);
  font-family: var(--ehr-font-display);
  font-size: 22px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-section-top p {
  margin: 0;
  font-size: 14.5px;
  color: var(--ehr-ink-2);
}

.ehr-stage-track {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--ehr-s-5);
}

.ehr-stage-card {
  background-color: var(--ehr-surface);
  color: var(--ehr-ink);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-lg);
  padding: var(--ehr-s-5);
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
  transition: border-color 0.16s ease, transform 0.16s ease;
}

.ehr-stage-card:hover {
  border-color: var(--ehr-brand);
  transform: translateY(-2px);
}

.ehr-stage-card.current {
  border: 1.5px solid var(--ehr-brand);
  box-shadow: 0 4px 16px var(--ehr-brand-ring);
}

.ehr-stage-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
}

.ehr-stage-order {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
}

.ehr-stage-count {
  font-size: 13px;
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-stage-card h3 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--ehr-ink);
}

.ehr-stage-guide {
  margin: 0;
  font-size: 14px;
  color: var(--ehr-ink-2);
  line-height: 1.65;
}

.ehr-node-dots {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
  margin-top: auto;
  padding-top: var(--ehr-s-1);
}

.ehr-ch-node {
  min-inline-size: 28px;
  min-block-size: 28px;
  padding: 0 var(--ehr-s-1);
  border-radius: var(--ehr-r-sm);
  font-size: 12px;
  font-weight: 700;
  display: inline-grid;
  place-items: center;
  text-decoration: none;
  background-color: var(--ehr-surface-subtle);
  border: 1px solid var(--ehr-border-strong);
  color: var(--ehr-ink-2);
  transition: border-color 0.15s ease, transform 0.12s ease, color 0.15s ease;
}

.ehr-ch-node:hover {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
  transform: translateY(-1px);
}

.ehr-ch-node.learning {
  background-color: var(--ehr-warn-soft);
  border-color: var(--ehr-warn-border);
  color: var(--ehr-warn);
}

.ehr-ch-node.done {
  background-color: var(--ehr-brand-soft);
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
}

.ehr-ch-node.solid {
  background-color: var(--ehr-ok);
  border-color: var(--ehr-ok);
  color: var(--ehr-ink-on-accent);
}

.ehr-stage-foot {
  margin-top: var(--ehr-s-1);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
}

.ehr-stage-range {
  font-size: 13px;
  color: var(--ehr-ink-3);
}

/* 第三区块：四张无外框高频工具卡 */
.ehr-tools-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ehr-s-4);
  margin-bottom: var(--ehr-s-6);
}

.ehr-tool-card {
  position: relative;
  background-color: var(--ehr-surface-subtle);
  color: var(--ehr-ink);
  border-radius: var(--ehr-r-md);
  padding: var(--ehr-s-5);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ehr-s-2);
  transition: background-color 0.15s ease;
}

.ehr-tool-card:hover {
  background-color: var(--ehr-surface-hover);
}

.ehr-tool-card h3 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: 16px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-tool-card p {
  margin: 0;
  font-size: 13.5px;
  color: var(--ehr-ink-2);
  line-height: 1.6;
}

.ehr-tool-foot {
  margin-top: auto;
  padding-top: var(--ehr-s-2);
}

.ehr-tool-action {
  display: inline-flex;
  align-items: center;
  padding: var(--ehr-s-2) var(--ehr-s-3);
  min-block-size: 36px;
  border-radius: var(--ehr-r-sm);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  font-size: 13px;
  font-weight: 600;
  color: var(--ehr-brand);
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.ehr-tool-action::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: var(--ehr-r-md);
}

.ehr-tool-action:hover {
  border-color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-tool-action.alert {
  color: var(--ehr-bad);
  border-color: var(--ehr-bad-border);
}

.ehr-tool-action.alert:hover {
  background-color: var(--ehr-bad-soft);
  border-color: var(--ehr-bad);
}

/* 五阶段备考路线 */
.ehr-phase-bar {
  padding-top: var(--ehr-s-6);
  margin-top: var(--ehr-s-6);
  border-top: 1px solid var(--ehr-border);
}

.ehr-phase-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  margin-bottom: var(--ehr-s-4);
}

.ehr-phase-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
}

.ehr-phase-title-row h2 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: 18px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-phase-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
  font-size: 13.5px;
  color: var(--ehr-ink-2);
}

.ehr-phase-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--ehr-s-4);
}

.ehr-phase-item {
  padding-top: var(--ehr-s-3);
  border-top: 3px solid var(--ehr-border);
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-1);
}

.ehr-phase-item.past {
  border-top-color: var(--ehr-ok);
}

.ehr-phase-item.current {
  border-top-color: var(--ehr-brand);
}

.ehr-phase-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  font-size: 12px;
  font-weight: 700;
}

.ehr-phase-no {
  color: var(--ehr-ink-3);
}

.ehr-phase-item.current .ehr-phase-no,
.ehr-phase-item.current .ehr-phase-state {
  color: var(--ehr-brand);
}

.ehr-phase-item.past .ehr-phase-state {
  color: var(--ehr-ok);
}

.ehr-phase-state {
  color: var(--ehr-ink-3);
}

.ehr-phase-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--ehr-ink);
  line-height: 1.4;
}

.ehr-phase-dates {
  font-size: 12px;
  color: var(--ehr-ink-3);
}

@media (max-width: 1024px) {
  .ehr-stage-track {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ehr-tools-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ehr-phase-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .ehr-hero-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 680px) {
  .ehr-home {
    padding: var(--ehr-s-5) var(--ehr-s-4) var(--ehr-s-10);
  }

  .ehr-mission-card {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  .ehr-mission-body {
    padding: var(--ehr-s-6) var(--ehr-s-5);
  }

  .ehr-mission-art {
    min-height: 180px;
    max-height: 220px;
  }

  .ehr-mission-art::before {
    background: var(--ehr-hero-fade-mobile);
  }

  .ehr-mission-art img {
    object-position: center 42%;
  }

  .ehr-review-panel {
    padding: var(--ehr-s-5);
    min-height: 0;
  }

  .ehr-stage-track,
  .ehr-tools-grid,
  .ehr-phase-list {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (pointer: coarse) {
  .ehr-ch-node {
    min-inline-size: 36px;
    min-block-size: 36px;
    font-size: 13px;
  }

  .ehr-due-check-cell {
    min-inline-size: 36px;
    min-block-size: 36px;
    padding-top: 0;
  }
}

@media (max-width: 480px) {
  .ehr-section-top .ehr-tablist {
    overflow: visible;
  }

  .ehr-tab-scope {
    display: none;
  }
}
</style>
