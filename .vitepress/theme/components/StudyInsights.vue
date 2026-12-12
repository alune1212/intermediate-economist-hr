<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { chapterLink, subjects, type Chapter } from '../../data/chapters'
import { mockHistory, studySnapshot } from '../journal'
import { useMistakeQuizzes } from '../mistake-quizzes'
import { loadQuiz, quizIds } from '../quiz'
import { state } from '../store'
import { studyDate } from '../study-clock'
import { sectionRevisits } from '../study'
import './journal.css'

defineProps<{ planning?: boolean }>()
defineEmits<{ plan: [task: string] }>()

const { mistakes, failed, retryFailed, loading, unmatched } = useMistakeQuizzes(
  () => studyDate.value ? state.mistakes : undefined, quizIds, loadQuiz
)
const snapshot = computed(() => studySnapshot(state, mistakes.value))
const priority = computed(() => snapshot.value.errors[0])
const sections = computed(() => sectionRevisits(state.revisit))
const latest = computed(() => {
  const history = mockHistory(state.mocks)
  return history.filter((item, index) =>
    history.findIndex(other => other.record.subject === item.record.subject) === index)
})
const hasData = computed(() => sections.value.length || snapshot.value.cards.length ||
  snapshot.value.recent.length || Object.keys(state.mistakes).length)

function name(chapter: Chapter) {
  return `${subjects[chapter.subject].short}第 ${chapter.no} 章 · ${chapter.title}`
}
</script>

<template>
  <div v-if="studyDate" class="ehr-journal">
    <div v-if="!hasData && (planning || !latest.length)" class="journal-prompt">
      还没有自测、错题或再练记录。<a :href="withBase('/')">从首页选一章</a>，先试着独立答题，再看解析。
    </div>
    <div v-if="loading" role="status">正在核对错题…</div>
    <div v-else-if="failed" class="journal-actions">
      <span role="alert">部分错题暂时无法核对。</span>
      <button type="button" class="ehr-text-action" @click="retryFailed">重新加载</button>
    </div>
    <div v-else-if="snapshot.errors.length || unmatched.length" class="journal-entry">
      <template v-if="priority">
        <strong>错题本中有 {{ snapshot.errors.length }} 题，先练这一题</strong>
        <span>{{ name(priority.chapter) }}{{ priority.point ? ' · ' + priority.point : '' }}</span>
        <span>这题有 {{ priority.mistake.wrong }} 次没拿满分。{{ priority.mistake.reason ? '上次记下的原因是「' + priority.mistake.reason + '」。' : '重做时先说出判断依据。' }}</span>
        <div class="journal-actions">
          <a :href="withBase('/03-practice/mistakes/?chapter=' + priority.chapter.id)">重做本章错题</a>
          <button v-if="planning" type="button" class="ehr-text-action"
            @click="$emit('plan', '重做' + name(priority.chapter) + '的错题' + (priority.point ? '，重点看' + priority.point : '') + '。')">加入下周计划</button>
        </div>
      </template>
      <a v-if="unmatched.length" :href="withBase('/03-practice/mistakes/')">另有 {{ unmatched.length }} 条旧记录待核对</a>
    </div>
    <div v-if="sections.length" class="journal-entry">
      <strong>标记再练的 {{ sections.length }} 节</strong>
      <span v-if="sections.length > 3" class="ehr-muted">按预约时间列出最早的三节。</span>
      <div v-for="{ key, chapter, date, section } in sections.slice(0, 3)" :key="key" class="journal-actions">
        <span class="ehr-muted">{{ date }}</span>
        <a :href="withBase(chapterLink(chapter) + '#section-' + section)">
          {{ subjects[chapter.subject].short }}第 {{ chapter.no }} 章 · {{ chapter.sections[section - 1] }}
        </a>
        <button v-if="planning" type="button" class="ehr-text-action"
          @click="$emit('plan', '再练' + name(chapter) + '，复述「' + chapter.sections[section - 1] + '」。')">加入下周计划</button>
      </div>
    </div>
    <div v-if="snapshot.cards.length" class="journal-entry">
      <strong>还要再练的速记卡</strong>
      <span v-if="snapshot.cards.length > 3" class="ehr-muted">先看标记最多的三章。</span>
      <div v-for="{ chapter, count, first } in snapshot.cards.slice(0, 3)" :key="chapter.id" class="journal-actions">
        <a :href="withBase(chapterLink(chapter) + '#recall-' + first)">{{ name(chapter) }} · {{ count }} 张</a>
        <button v-if="planning" type="button" class="ehr-text-action"
          @click="$emit('plan', '合上讲义，复述' + name(chapter) + '的 ' + count + ' 张速记卡。')">加入下周计划</button>
      </div>
    </div>
    <div v-if="snapshot.recent.length" class="journal-entry">
      <strong>最近自测</strong>
      <span class="ehr-muted">每章只保留最近一次成绩，这里最多列三章。</span>
      <div v-for="{ chapter, quiz } in snapshot.recent" :key="chapter.id" class="journal-actions">
        <span class="ehr-muted">{{ quiz.at }}</span>
        <a :href="withBase(chapterLink(chapter) + '#自测题')">{{ name(chapter) }} · <span class="journal-score">{{ quiz.last }} / {{ quiz.total }} 分</span></a>
        <button v-if="planning" type="button" class="ehr-text-action"
          @click="$emit('plan', '独立重做' + name(chapter) + '的自测题。')">加入下周计划</button>
      </div>
    </div>
    <template v-if="!planning">
      <div v-for="{ record, total, advice } in latest" :key="record.subject" class="journal-entry">
        <strong>{{ subjects[record.subject].short }}最近一次模考</strong>
        <span>{{ record.date }}　{{ record.title }}</span>
        <span>得分 {{ total }} / 140，用时 {{ record.minutes }} 分钟</span>
        <span>{{ advice }}</span>
      </div>
    </template>
  </div>
</template>
