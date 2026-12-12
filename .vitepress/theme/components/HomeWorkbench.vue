<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import {
  chapters,
  chapterLink,
  orderedParts,
  partLink,
  mergedRecommendedChapters,
  subjects,
  type Chapter,
  type Subject
} from '../../data/chapters'
import { lessons } from '../../data/lessons'
import LearningPrompt from './LearningPrompt.vue'
import { DEFAULT_EXAM_DATE, REVIEW_LABELS, phases } from '../../data/plan'
import {
  getProgress,
  state,
  stateVersion,
  setRevisit,
  toggleReview
} from '../store'
import { DEFAULT_STATUS, STATUS_LABEL, bestScoreTotal, emptyProgress, isCompleted } from '../study-state'
import {
  collectDueReviews,
  evaluatePhase,
  evaluatePlanOverall,
  selectNextMissionChapter,
  validBookmark,
  nextReviewDate,
  sectionRevisits,
  type DueReviewItem
} from '../study'
import { daysToExam as daysLeft, refreshStudyClock, studyDate as nowDate } from '../study-clock'
import { openExamDateDialog } from '../dialog'
import { buildCatalogHref, catalogFilters } from '../catalog'
import LegalQuickDialog from './LegalQuickDialog.vue'
import ManualTabs from './ManualTabs.vue'
import ProgressIO from './ProgressIO.vue'

const mounted = ref(false)
const legalDialogRef = ref<InstanceType<typeof LegalQuickDialog> | null>(null)
const sessionReviewedKeys = ref(new Set<string>())
const liveNotice = ref('')
const takeBreak = ref(false)

const pathTabs = (['hr', 'econ'] as const).map((key) => {
  const partCount = orderedParts(key).length
  const partUnit = key === 'hr' ? '站' : '板块'
  const chapterCount = chapters.filter((c) => c.subject === key).length
  return {
    key,
    label: subjects[key].short,
    detail: `（${partCount} ${partUnit} ${chapterCount} 章）`,
    id: `ehr-path-tab-${key}`,
    panelId: `ehr-path-panel-${key}`
  }
})
const activePathSubject = ref<Subject>('hr')

const HR_PART_GUIDE: Record<string, string> = {
  'hr-2': '从小吴的工单看激励为什么失效，再看看主管怎样带新人、企业怎样留住人。',
  'hr-3': '跟着一家企业从招人走到考核、发薪和培训。每读一个案例，先找出决定下一步的证据。',
  'hr-1': '签合同、交社保、发生争议时，谁要在什么时候做什么？把当事人和日期排成一条线。'
}

const ECON_PART_GUIDE: Record<string, string> = {
  'econ-1': '从咖啡降价画起，区分价格、销量和整条需求曲线的变化。',
  'econ-2': '一笔税款怎么计算？它又怎样进入预算，变成一项公共支出？',
  'econ-3': '沿着一笔贷款，区分央行工具、商业银行业务与金融监管。',
  'econ-4': '先看看九个人的工资。为什么八个人都没拿到平均数？再练抽样和趋势分析。',
  'econ-5': '从一笔买卖入账开始，追踪它怎样改变资产、利润和现金流。',
  'econ-6': '签了买卖合同，东西就归买方了吗？先分清合同和物权，再看公司与股东的责任。'
}

onMounted(() => {
  mounted.value = true
})

watch(stateVersion, () => {
  sessionReviewedKeys.value.clear()
  takeBreak.value = false
  liveNotice.value = ''
})

const examDate = computed(() => (mounted.value && state.examDate ? state.examDate : DEFAULT_EXAM_DATE))
const isEstimatedExamDate = computed(() => !mounted.value || !state.examDate)

// 首屏和水合前用空进度执行同一推荐规则。
const missionChapter = computed(() => selectNextMissionChapter(mounted.value ? getProgress : emptyProgress))

const missionProgress = computed(() => {
  if (!mounted.value || !missionChapter.value) return emptyProgress()
  return getProgress(missionChapter.value.id)
})

const missionQuiz = computed(() => {
  if (!mounted.value || !missionChapter.value) return undefined
  return state.quiz[missionChapter.value.id]
})

const saved = computed(() => missionChapter.value && missionProgress.value.status === 'learning'
  ? validBookmark(missionChapter.value, missionProgress.value) : undefined)
const missionHref = computed(() => missionChapter.value
  ? withBase(chapterLink(missionChapter.value)) : withBase('/03-practice/mistakes/'))
const nextSection = computed(() => {
  if (!saved.value || !missionChapter.value) return
  const seen = missionProgress.value.studied ?? []
  const remaining = missionChapter.value.sections.map((_, i) => i + 1).filter(n => !seen.includes(n))
  return remaining.find(n => n > saved.value!.section) ?? remaining[0]
})
const continuation = computed(() => missionHref.value + (
  !saved.value ? '#first-question' : nextSection.value ? '#section-' + nextSection.value : '#自测题'
))
const recommended = computed(() => mergedRecommendedChapters().find(c => c.id !== missionChapter.value?.id && !isCompleted(chapterStatus(c))))
const nextDate = computed(() => mounted.value
  ? chapters.map(c => nextReviewDate(getProgress(c.id))).filter((d): d is string => !!d).sort()[0]
  : undefined)
const extras = computed(() => mounted.value ? sectionRevisits(state.revisit) : [])
const extra = computed(() => extras.value.find(item => item.date <= nowDate.value))

const totalDoneCount = computed(() => chapters.filter((c) => isCompleted(chapterStatus(c))).length)

const totalSolidCount = computed(() => {
  if (!mounted.value) return 0
  let n = 0
  for (const c of chapters) {
    if (getProgress(c.id).status === 'solid') n++
  }
  return n
})

const mistakeCount = computed(() => (mounted.value ? Object.keys(state.mistakes).length : 0))

const sessionDueItems = computed(() =>
  nowDate.value ? collectDueReviews(nowDate.value, getProgress, sessionReviewedKeys.value) : []
)
const pendingDueCount = computed(() => sessionDueItems.value.filter((item) => !isItemReviewed(item)).length)

const due = computed(() => sessionDueItems.value.find(item => !isItemReviewed(item)))
const task = computed(() => takeBreak.value ? undefined : due.value ?? extra.value)
const missionLabel = computed(() => missionQuiz.value && !missionProgress.value.firstDate
  ? '已自测，尚未安排复习' : missionProgress.value.status === 'learning' ? '学习中' : '')

function finishTask() {
  if (due.value) onToggleDueItem(due.value)
  else if (extra.value) {
    const { chapter, section } = extra.value
    setRevisit(chapter.id, section, false)
    liveNotice.value = '本节加练已完成。'
  }
  takeBreak.value = true
}

function chapterStatus(c: Chapter) {
  if (!mounted.value) return DEFAULT_STATUS
  return getProgress(c.id).status
}

function buildSubjectStages(subject: Subject) {
  const partList = orderedParts(subject, subject === 'hr' ? 'recommended' : 'book')
  const guideMap = subject === 'hr' ? HR_PART_GUIDE : ECON_PART_GUIDE
  return partList.map((p, idx) => {
    const items = chapters.filter((c) => c.part === p.key).map((chapter) => ({
      chapter,
      status: chapterStatus(chapter),
      href: withBase(chapterLink(chapter))
    }))
    const firstNo = items[0]?.chapter.no ?? 0
    const lastNo = items.at(-1)?.chapter.no ?? 0
    return {
      part: p,
      orderLabel: subject === 'hr' ? `第 ${idx + 1} 站` : `板块 ${idx + 1}`,
      rangeLabel: `第 ${firstNo} 至 ${lastNo} 章`,
      guide: guideMap[p.key] ?? '',
      done: items.filter(({ status }) => isCompleted(status)).length,
      total: items.length,
      isCurrent: mounted.value && missionChapter.value?.part === p.key,
      catalogHref: withBase(partLink(p)),
      items
    }
  })
}

const stagesBySubject = computed(() => ({ hr: buildSubjectStages('hr'), econ: buildSubjectStages('econ') }))

// 工具卡随当前路径区所选科目联动
const activeSubjectInfo = computed(() => subjects[activePathSubject.value])
const activeSubjectChapters = computed(() => chapters.filter((c) => c.subject === activePathSubject.value))
const activeChangedCount = computed(() => activeSubjectChapters.value.filter(catalogFilters.changed.matches).length)
const activeStar5Count = computed(() => activeSubjectChapters.value.filter(catalogFilters.star5.matches).length)
const activeChangedHref = computed(() =>
  withBase(buildCatalogHref(activePathSubject.value, 'changed'))
)
const activeStar5Href = computed(() =>
  withBase(buildCatalogHref(activePathSubject.value, 'star5'))
)

// 五阶段备考路线状态
const planOverall = computed(() => evaluatePlanOverall(phases, nowDate.value))
const phaseRows = computed(() =>
  phases.map((p, idx) => {
    const res = evaluatePhase(p, nowDate.value)
    let stateLabel = '待开始'
    if (res.state === 'past') stateLabel = '已结束'
    else if (res.state === 'current') stateLabel = `时间已过 ${res.pct}%`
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
  refreshStudyClock()
  toggleReview(item.chapterId, item.reviewIndex)
  const doneNow = isItemReviewed(item)
  if (doneNow) sessionReviewedKeys.value.add(item.key)
  else sessionReviewedKeys.value.delete(item.key)
  const left = pendingDueCount.value
  liveNotice.value = doneNow
    ? `已完成第 ${item.chapter.no} 章 ${item.chapter.title} 的 D+${item.reviewDay} 复习打卡，当前待复习 ${left} 项。`
    : `已撤销第 ${item.chapter.no} 章 ${item.chapter.title} 的 D+${item.reviewDay} 复习打卡，当前待复习 ${left} 项。`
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
    <section class="ehr-hero-grid" aria-label="今天学什么">
      <article class="ehr-mission-card" :class="{ 'review-first': task }" aria-label="今天的学习任务">
        <div class="ehr-mission-body">
          <template v-if="task">
            <h1 class="ehr-mission-section">
              {{ due ? 'D+' + due.reviewDay + ' 复习' : '预约加练' }} · {{ task.chapter.title }}
            </h1>
            <LearningPrompt
              :key="task.key + stateVersion" :chapter="task.chapter"
              :review-index="due?.reviewIndex" :extra-section="due ? undefined : extra?.section"
              @reviewed="finishTask"
            />
            <button type="button" class="ehr-text-action ehr-pause" @click="takeBreak = true">先学新课</button>
          </template>
          <template v-else-if="missionChapter">
            <div class="ehr-mission-meta">
              <span>{{ subjects[missionChapter.subject].short }} · 第 {{ missionChapter.no }} 章</span>
              <span v-if="missionLabel">{{ missionLabel }}</span>
            </div>
            <h1 class="ehr-mission-title">
              {{ saved ? missionChapter.sections[saved.section - 1] : lessons[missionChapter.id].open.stem }}
            </h1>
            <p class="ehr-mission-lede">
              {{ missionChapter.title }} · {{ saved ? '上次学到第 ' + saved.section + ' 节' : '共 ' + missionChapter.sections.length + ' 节' }}
            </p>
            <div v-if="totalDoneCount || missionQuiz" class="ehr-mission-progress">
              <progress v-if="totalDoneCount" class="ehr-progress-native ehr-mission-progress-bar"
                :value="totalDoneCount" :max="chapters.length" aria-label="一轮完成章节数" />
              <span v-if="totalDoneCount" class="ehr-num">一轮完成 {{ totalDoneCount }} / {{ chapters.length }} 章</span>
              <span v-if="missionQuiz" class="ehr-mission-best ehr-num">
                自测最佳 {{ missionQuiz.best }}/{{ bestScoreTotal(missionQuiz) }}
              </span>
            </div>
            <div class="ehr-mission-actions">
              <a :href="continuation" class="ehr-btn-primary">
                <template v-if="saved">{{ nextSection ? '继续第 ' + nextSection + ' 节' : '做章末自测' }}</template>
                <template v-else>{{ missionChapter.id === 'hr-07' ? '先试一道工单题' : '先试一道题' }}</template>
              </a>
              <a v-if="saved" :href="missionHref + '#section-' + saved.section" class="ehr-btn-outline">回看第 {{ saved.section }} 节</a>
              <a v-else :href="missionHref + '#本章导读'" class="ehr-btn-outline">直接读讲义</a>
            </div>
            <div v-if="saved" class="ehr-pause ehr-mission-actions">
              <a v-if="nextSection" class="ehr-text-action" :href="missionHref + '#自测题'">章末自测</a>
              <a v-if="recommended" class="ehr-text-action"
                :href="withBase(chapterLink(recommended)) + '#first-question'">按推荐顺序学 · {{ recommended.title }}</a>
            </div>
          </template>

          <template v-else>
            <h1 class="ehr-mission-title">两科 56 章一轮学习已全部完成</h1>

            <div class="ehr-mission-meta">
              <span class="ehr-tag ok">一轮完成</span>
              <span class="ehr-tag ghost ehr-num">已巩固 {{ totalSolidCount }} / {{ chapters.length }} 章</span>
            </div>

            <p class="ehr-mission-lede">
              从一道曾经做错的题开始，试着说清当时漏看了哪个条件。也可以用速查表检验还分不清的概念。
            </p>

            <div class="ehr-mission-progress">
              <progress
                class="ehr-progress-native ehr-mission-progress-bar complete"
                :value="chapters.length"
                :max="chapters.length"
                :aria-label="`两科一轮学习总进度，已完成 ${chapters.length} / ${chapters.length} 章`"
              />
              <span class="ehr-num">56 / 56 章已完成</span>
            </div>

            <div class="ehr-mission-actions">
              <a
                :href="withBase(mistakeCount > 0 ? '/03-practice/mistakes/' : '/04-cheat-sheets/')"
                class="ehr-btn-primary"
              >
                {{ mistakeCount > 0 ? `查看错题本（${mistakeCount} 条记录）` : '打开冲刺速查总览' }}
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

        <div v-if="!task" class="ehr-mission-art" aria-hidden="true">
          <picture class="ehr-hero-pic ehr-hero-pic-light">
            <source :srcset="withBase('/images/hero-equilibrium.webp')" type="image/webp" />
            <img
              :src="withBase('/images/hero-equilibrium.jpg')"
              alt=""
              width="1200"
              height="896"
              fetchpriority="high"
              decoding="async"
            />
          </picture>
          <picture class="ehr-hero-pic ehr-hero-pic-dark">
            <source :srcset="withBase('/images/hero-equilibrium-dark.webp')" type="image/webp" />
            <img
              :src="withBase('/images/hero-equilibrium-dark.jpg')"
              alt=""
              width="1200"
              height="896"
              fetchpriority="high"
              decoding="async"
            />
          </picture>
        </div>
      </article>

      <!-- 右侧：今日到期复习 -->
      <section class="ehr-review-panel" aria-labelledby="ehr-review-heading">
        <div class="ehr-review-head">
          <h2 id="ehr-review-heading">今日到期复习</h2>
          <span
            v-if="!mounted || pendingDueCount || sessionReviewedKeys.size"
            class="ehr-review-chip ehr-num"
            :class="{ clear: mounted && pendingDueCount === 0 }"
          >
            {{ !mounted ? '加载中' : pendingDueCount > 0 ? `待复习 ${pendingDueCount} 项` : '本次已完成' }}
          </span>
        </div>

        <p :class="takeBreak ? 'ehr-muted' : 'ehr-sr-only'" aria-live="polite">{{ liveNotice }}</p>
        <button v-if="takeBreak && (due || extra)" type="button" class="ehr-btn-outline" @click="takeBreak = false">继续复习</button>
        <details v-if="extras.length" class="ehr-extras">
          <summary>预约加练 {{ extras.length }} 节 · 最近 {{ extras[0].date }}</summary>
          <div v-for="item in extras" :key="item.key">
            <a :href="withBase(chapterLink(item.chapter)) + '#section-' + item.section">
              {{ item.date }} · {{ item.chapter.sections[item.section - 1] }}
            </a>
            <button type="button" class="ehr-link-btn" @click="setRevisit(item.chapter.id, item.section, false)">取消</button>
          </div>
        </details>

        <div v-if="!mounted" class="ehr-review-empty">
          <p>正在读取本地间隔复习日程（{{ REVIEW_LABELS.join(' / ') }}）。</p>
        </div>

        <div v-else-if="sessionDueItems.length === 0" class="ehr-review-empty">
          <p class="ehr-review-empty-title">{{ nextDate ? '下次复习 ' + nextDate : '今天没有到期的章节' }}</p>
          <p v-if="!nextDate && !totalDoneCount" class="ehr-review-empty-desc">学完一节，点「记到这里，后天复习」。回来时先凭记忆回答，再核对讲义。</p>
          <p v-else class="ehr-review-empty-desc">第 2 天回想原因，第 7 天换一道题，第 21 天试着解释新情境。</p>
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
                <template v-else-if="item.overdueDays > 0">
                  　<span class="ehr-due-date">已逾期 {{ item.overdueDays }} 天</span><span class="ehr-due-date">（{{ item.dueDate }}）</span>
                </template>
                <template v-else>
                  　<span class="ehr-due-date">今日到期</span><span class="ehr-due-date">（{{ item.dueDate }}）</span>
                </template>
              </span>
            </div>
            <span class="ehr-due-cycle ehr-num">
              {{ isItemReviewed(item) ? '已复习' : `D+${item.reviewDay}` }}
            </span>
          </li>
        </ul>

        <div class="ehr-review-foot">
          <span class="ehr-review-rhythm ehr-num">间隔复习 {{ REVIEW_LABELS.join(' / ') }}</span>
          <button
            type="button"
            class="ehr-foot-action ehr-foot-exam-trigger ehr-num"
            @click="onOpenExamDate"
          >
            目标日 {{ examDate }}（距考 {{ daysLeft !== null ? daysLeft : '—' }} 天）
          </button>
          <a :href="withBase('/03-practice/mistakes/')" class="ehr-foot-link ehr-num">
            错题本 {{ mistakeCount }} 条
          </a>
        </div>
      </section>
    </section>

    <!-- 第二区块：按科目选课（立于薄雾画布上，无外框套娃） -->
    <section class="ehr-section-block" aria-labelledby="ehr-path-heading">
      <div class="ehr-section-top">
        <div>
          <h2 id="ehr-path-heading">按科目选课</h2>
          <p>可以从熟悉的一章开始，也可以按推荐顺序交替学两科。</p>
        </div>

        <ManualTabs
          v-model="activePathSubject"
          :tabs="pathTabs"
          class="ehr-path-tabs"
          label="切换科目学习顺序"
        />
      </div>

      <div
        v-for="tab in pathTabs"
        :key="tab.key"
        :id="tab.panelId"
        role="tabpanel"
        :aria-labelledby="tab.id"
        :hidden="activePathSubject !== tab.key ? ('until-found' as unknown as boolean) : undefined"
        @beforematch="activePathSubject = tab.key"
      >
        <div class="ehr-stage-track">
          <article
            v-for="stage in stagesBySubject[tab.key]"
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
              <a :href="stage.catalogHref" class="ehr-text-action">进入本{{ tab.key === 'hr' ? '部分' : '板块' }}目录</a>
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
            当前保存 {{ mistakeCount }} 条错题记录。章节自测和错题重做均累计连对，重做答满分且累计连对至少 2 次时自动移出。
          </p>
          <div class="ehr-tool-foot">
            <a
              :href="withBase('/03-practice/mistakes/')"
              class="ehr-tool-action ehr-num"
              :class="{ alert: mistakeCount > 0 }"
            >
              查看错题本
            </a>
          </div>
        </article>

        <article class="ehr-tool-card">
          <h3>五星高频冲刺</h3>
          <p class="ehr-num">
            {{ activeSubjectInfo.short }}有 {{ activeStar5Count }} 章标为五星，可对照错题决定先看哪一章。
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
            <a :href="withBase('/03-practice/mock-exams/')" class="ehr-text-action">记一次模考</a>
            <a :href="withBase('/05-logs/')" class="ehr-text-action">本周复盘</a>
          </div>
        </div>

        <p v-if="!isEstimatedExamDate" class="ehr-muted">调整目标日只影响倒计时，下方日期沿用五阶段示例日历。</p>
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
  container-type: inline-size;
  container-name: home-stage;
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
  font-size: clamp(1.375rem, 1.05rem + 0.86vw, 1.75rem);
  font-weight: 700;
  line-height: 1.52;
  color: var(--ehr-ink);
  text-wrap: pretty;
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
  font-size: var(--ehr-fs-base);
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
  font-size: var(--ehr-fs-sm);
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-mission-progress-bar {
  flex: 1 1 120px;
  max-inline-size: 176px;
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

.ehr-mission-art::after {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--ehr-hero-vignette);
  pointer-events: none;
  z-index: 2;
}

.ehr-hero-pic {
  width: 100%;
  height: 100%;
}

.ehr-mission-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 62% center;
  display: block;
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
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-2);
  margin-bottom: var(--ehr-s-3);
}

.ehr-review-head h2 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: var(--ehr-fs-lg);
  font-weight: 700;
  color: var(--ehr-ink);
  text-wrap: balance;
}

.ehr-review-chip {
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
  font-size: var(--ehr-fs-note);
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
  font-size: var(--ehr-fs-sm);
  line-height: 1.7;
}

.ehr-review-empty-title {
  margin: 0 0 var(--ehr-s-2);
  font-size: var(--ehr-fs-base);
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
  max-block-size: 19rem;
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
  min-inline-size: 24px;
  min-block-size: 24px;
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
  min-block-size: 24px;
  padding-block: 1px;
  font-size: var(--ehr-fs-body-sm);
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
  font-size: var(--ehr-fs-note);
  color: var(--ehr-ink-3);
  line-height: 1.45;
}

.ehr-due-date {
  white-space: nowrap;
}

.ehr-due-cycle {
  font-size: var(--ehr-fs-note);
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

.ehr-review-rhythm {
  display: none;
  font-size: var(--ehr-fs-caption);
  color: var(--ehr-ink-3);
  white-space: nowrap;
}

.ehr-foot-action,
.ehr-foot-link {
  background: transparent;
  border: none;
  padding: var(--ehr-s-1) var(--ehr-s-2);
  min-block-size: 36px;
  border-radius: var(--ehr-r-sm);
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  color: var(--ehr-brand);
  white-space: nowrap;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.15s ease, color 0.15s ease;
}

@media (min-width: 1200px) {
  .ehr-review-rhythm {
    display: inline-flex;
    align-items: center;
  }

  .ehr-foot-exam-trigger {
    display: none;
  }
}

.ehr-foot-action:hover,
.ehr-foot-link:hover {
  background-color: var(--ehr-brand-soft);
  color: var(--ehr-brand-deep);
}

/* 第二区块：按科目选课（立于画布上，无外层白框） */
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
  font-size: var(--ehr-fs-xl);
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-section-top p {
  margin: 0;
  font-size: var(--ehr-fs-body-sm);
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
  font-size: var(--ehr-fs-note);
  font-weight: 700;
  color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
  padding: var(--ehr-s-1) var(--ehr-s-3);
  border-radius: var(--ehr-r-pill);
}

.ehr-stage-count {
  font-size: var(--ehr-fs-caption);
  font-weight: 600;
  color: var(--ehr-ink-2);
}

.ehr-stage-card h3 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: var(--ehr-fs-title-sm);
  font-weight: 700;
  line-height: 1.35;
  color: var(--ehr-ink);
}

.ehr-stage-guide {
  margin: 0;
  font-size: var(--ehr-fs-sm);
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
  font-size: var(--ehr-fs-xs);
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
  font-size: var(--ehr-fs-caption);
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
  border: 1px solid transparent;
  border-radius: var(--ehr-r-md);
  padding: var(--ehr-s-5);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ehr-s-2);
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.ehr-tool-card:hover {
  background-color: var(--ehr-surface-hover);
  border-color: var(--ehr-border);
}

.ehr-tool-card h3 {
  margin: 0;
  font-family: var(--ehr-font-display);
  font-size: var(--ehr-fs-md);
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-tool-card p {
  margin: 0;
  font-size: var(--ehr-fs-sub);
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
  font-size: var(--ehr-fs-caption);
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
  font-size: var(--ehr-fs-lg);
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-phase-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
  font-size: var(--ehr-fs-sub);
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
  font-size: var(--ehr-fs-xs);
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
  font-size: var(--ehr-fs-sm);
  font-weight: 700;
  color: var(--ehr-ink);
  line-height: 1.4;
}

.ehr-phase-dates {
  font-size: var(--ehr-fs-xs);
  color: var(--ehr-ink-3);
}

@container home-stage (width < 64rem) {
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

@container home-stage (width < 60rem) {
  .ehr-hero-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container home-stage (width < 45rem) {
  .ehr-mission-card {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  .ehr-mission-body {
    padding: var(--ehr-s-6) var(--ehr-s-5);
  }

  .ehr-mission-art {
    min-height: 180px;
    max-height: 240px;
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

@container home-stage (width >= 30rem) and (width < 45rem) {
  .ehr-mission-art {
    min-height: 240px;
    max-height: 300px;
  }

  .ehr-mission-art img {
    width: auto;
    max-width: 100%;
    height: 100%;
    margin-inline: auto;
    object-fit: contain;
    object-position: center;
    mask-image: radial-gradient(ellipse 90% 90% at 50% 50%, var(--ehr-ink) 64%, transparent 100%);
  }
}

@media (max-width: 64em) {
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

@media (max-width: 60em) {
  .ehr-hero-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 45em) {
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
    min-inline-size: 40px;
    min-block-size: 40px;
    font-size: var(--ehr-fs-caption);
  }

  .ehr-due-check-cell {
    min-inline-size: 44px;
    min-block-size: 44px;
    padding-top: 0;
  }
}

@media (max-width: 480px) {
  .ehr-path-tabs {
    overflow: visible;
  }
}
.ehr-mission-card.review-first {
  grid-template-columns: minmax(0, 1fr);
  background: var(--ehr-surface);
}
.review-first .ehr-mission-body { padding: var(--ehr-s-6); }
.ehr-mission-section {
  min-width: 0;
  overflow-wrap: break-word;
  font-weight: 700;
  font-size: var(--ehr-fs-h2);
  line-height: 1.5;
  margin-bottom: var(--ehr-s-4);
}
.ehr-mission-meta, .ehr-extras {
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink-2);
}
.ehr-mission-meta { font-weight: 600; }
.ehr-pause { margin-top: var(--ehr-s-4); align-self: flex-start; }
.ehr-extras summary { cursor: pointer; margin-block: var(--ehr-s-3); }
.ehr-extras a { color: var(--ehr-brand); }
@container home-stage (width < 45rem) {
  .ehr-mission-art { display: none; }
  .review-first .ehr-mission-body { padding: var(--ehr-s-4); }
}
</style>
