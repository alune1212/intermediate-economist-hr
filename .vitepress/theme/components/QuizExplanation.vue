<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { chapterLink, chapters } from '../../data/chapters'
import { mistakeKey } from '../mistake-identity'
import { ORIGIN_LABEL, type Unit } from '../quiz-core'
import type { GradedResult } from '../quiz-session'
import { setMistakeReason, setRevisit, state } from '../store'
import { formatAnswer, gradeVerdict } from './quiz-presentation'

const props = defineProps<{ unit: Unit; grade: GradedResult; sameChapter?: boolean }>()
const emit = defineEmits<{ review: [section: number] }>()
const explanation = ref<HTMLElement | null>(null)
const reasons = ['概念混淆', '记忆不清', '审题失误', '计算错误', '多选漏选或错选', '没把握']
const mistake = computed(() => state.mistakes[mistakeKey(props.unit)])
const chapter = computed(() => chapters.find((c) => c.id === props.unit.chapter))
const section = computed(() => props.unit.section && chapter.value?.sections[props.unit.section - 1])
const comparison = computed(() => {
  const { reference, referenceRow } = props.unit
  return withBase('/04-cheat-sheets/comparison-tables#compare-' + reference +
    (referenceRow ? '-row-' + referenceRow : ''))
})
const revisit = computed(() => state.revisit?.[`${props.unit.chapter}:${props.unit.section}`])
const excerpt = ref('')

const lead = computed(() => {
  const { shortWhy, explain } = props.unit
  if (shortWhy) return shortWhy
  if (explain.length < 80) return explain
  return explain.match(/^.+?[。！？]/u)?.[0] ?? explain
})

function changeReason(event: Event) {
  setMistakeReason(mistakeKey(props.unit), (event.target as HTMLSelectElement).value)
}

// 只在展开时读取当前小节的正文，不复制讲义中的控件、链接或 HTML。
function readExcerpt(event: Event) {
  if (!(event.target as HTMLDetailsElement).open || excerpt.value) return
  const anchor = document.getElementById(`section-${props.unit.section}`)
  if (!anchor) return
  const heading = anchor.nextElementSibling
  // 同一术语常先出现在故事里，再出现在定义里。用解析中的词组区分这些段落。
  const point = props.unit.point?.replace(/\s/g, '') ?? ''
  const terms = [...new Set(Array.from(point.slice(1), (_, i) => point.slice(i, i + 2)))]
  const why = props.unit.explain.replace(/\s/g, '')
  const phrases = [...new Set(Array.from(why.slice(2), (_, i) => why.slice(i, i + 3)))]
  let best = 0
  let node = heading?.nextElementSibling
  while (node && !node.matches('h2,h3,.ehr-section-anchor')) {
    const parts = node.matches('p') ? [node] : node.querySelectorAll(':scope > li, tbody tr')
    for (const part of parts) {
      const text = part.matches('tr')
        ? Array.from(part.children, (cell) => cell.textContent?.trim()).join(' · ')
        : part.textContent?.trim()
      if (!text) continue
      const line = text.replace(/\s/g, '')
      const score = terms.filter((term) => line.includes(term)).length * 4 +
        phrases.filter((phrase) => line.includes(phrase)).length
      if (score > best) {
        best = score
        excerpt.value = text
      }
    }
    node = node.nextElementSibling
  }
}

defineExpose({
  focus: () => explanation.value?.focus()
})
</script>

<template>
  <div ref="explanation" class="ehr-explain" :class="[grade.status]">
    <div class="ehr-explain-head ehr-num">
      <strong>{{ gradeVerdict(grade) }}</strong>
      <span>标准答案：{{ formatAnswer(unit) }}</span>
      <span v-if="unit.point" class="ehr-explain-point">考点：{{ unit.point }}</span>
      <span
        v-if="unit.origin"
        class="ehr-tag small ehr-explain-origin"
      >
        {{ ORIGIN_LABEL[unit.origin] }}
      </span>
    </div>
    <p v-if="grade.removedFromMistakes" class="ehr-explain-removed">
      连续两次答对，这道题已移出错题本。
    </p>
    <p class="ehr-explain-body">{{ lead }}</p>
    <details v-if="lead !== unit.explain" class="ehr-reasoning">
      <summary>{{ unit.basis ? '完整解析与依据' : '完整解析' }}</summary>
      <p class="ehr-explain-body">{{ unit.explain }}</p>
      <p v-if="unit.basis" class="ehr-explain-basis">
        <strong>依据：</strong>{{ unit.basis }}
      </p>
    </details>
    <p v-else-if="unit.basis" class="ehr-explain-basis">
      <strong>依据：</strong>{{ unit.basis }}
    </p>
    <details v-if="sameChapter && section" class="ehr-reasoning" @toggle="readExcerpt">
      <summary>就地回读 · {{ section }}</summary>
      <p v-if="excerpt" class="ehr-explain-body">{{ excerpt }}</p>
      <p v-else class="ehr-muted">请打开本节讲义查看原文。</p>
    </details>
    <div v-if="section || unit.reference" class="ehr-explain-links">
      <button
        v-if="sameChapter && section && unit.section"
        type="button"
        class="ehr-text-action"
        @click="emit('review', unit.section)"
      >
        回看第 {{ unit.section }} 节讲义
      </button>
      <a
        v-else-if="chapter && section"
        :href="withBase(`${chapterLink(chapter)}#section-${unit.section}`)"
        target="_blank" rel="noopener" class="ehr-text-action"
      >
        回看《{{ section }}》（新标签页）
      </a>
      <a
        v-if="unit.reference"
        :href="comparison"
        target="_blank" rel="noopener" class="ehr-text-action"
      >
        查看易混对比表<template v-if="unit.referenceRow">第 {{ unit.referenceRow }} 行</template>（新标签页）
      </a>
    </div>
    <div v-if="grade.status !== 'correct' && mistake" class="ehr-quiz-actions">
      <label>
        这题错在哪？（可选）
        <select :value="mistake.reason ?? ''" @change="changeReason">
          <option value="">暂不记录</option>
          <option v-if="mistake.reason && !reasons.includes(mistake.reason)" :value="mistake.reason">{{ mistake.reason }}</option>
          <option v-for="reason in reasons" :key="reason" :value="reason">{{ reason }}</option>
        </select>
      </label>
      <label v-if="section && unit.section">
        <input
          type="checkbox"
          :checked="Boolean(revisit)"
          @change="setRevisit(unit.chapter, unit.section, !revisit)"
        />
        {{ revisit ? `已安排 ${revisit} 再练本节` : '明天再练本节' }}
      </label>
    </div>
  </div>
</template>

<style scoped>
.ehr-explain {
  margin-top: var(--ehr-s-5);
  padding: var(--ehr-s-4) var(--ehr-s-5);
  border-radius: var(--ehr-r-md);
  border: 1px solid var(--ehr-bad-border);
  background-color: var(--ehr-bad-soft);
}

.ehr-explain.correct {
  border-color: var(--ehr-ok-border);
  background-color: var(--ehr-ok-soft);
}

.ehr-explain.partial {
  border-color: var(--ehr-warn-border);
  background-color: var(--ehr-warn-soft);
}

.ehr-explain-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-3);
  margin-bottom: var(--ehr-s-2);
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink);
}

.ehr-explain-point {
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-sub);
}

.ehr-explain-origin {
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  color: var(--ehr-ink-2);
}

.ehr-explain-removed {
  margin: 0 0 var(--ehr-s-2) !important;
  font-size: var(--ehr-fs-sub);
  font-weight: 700;
  color: var(--ehr-ok);
}

.ehr-explain-body {
  margin: 0 !important;
  font-size: var(--ehr-fs-body-sm);
  line-height: 1.75;
  color: var(--ehr-ink);
}

.ehr-reasoning {
  margin-top: var(--ehr-s-2);
  font-size: var(--ehr-fs-body-sm);
}

.ehr-reasoning summary {
  cursor: pointer;
  min-block-size: 36px;
  padding-block: var(--ehr-s-2);
  color: var(--ehr-brand);
  font-weight: 600;
}

.ehr-explain-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
}

.ehr-explain-links .ehr-text-action {
  padding-inline: 0;
  white-space: normal;
}

.ehr-quiz-actions {
  font-size: var(--ehr-fs-body-sm);
}

.ehr-quiz-actions label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2);
  min-block-size: 44px;
  min-width: 0;
  cursor: pointer;
}

.ehr-quiz-actions label + label {
  flex-wrap: nowrap;
}

.ehr-quiz-actions select {
  max-width: 100%;
}
</style>
