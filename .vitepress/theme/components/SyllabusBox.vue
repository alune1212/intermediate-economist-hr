<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { chapters, partOf, subjects } from '../../data/chapters'
import { loadState, state } from '../store'

const props = defineProps<{ id: string }>()
const mounted = ref(false)
const manualOpen = ref(false)

onMounted(() => {
  loadState()
  mounted.value = true
  manualOpen.value = state.readingMode === 'review'
})

watch(
  () => state.readingMode,
  (mode) => {
    manualOpen.value = mode === 'review'
  }
)

const isReview = computed(() => mounted.value && state.readingMode === 'review')
const expanded = computed(() => isReview.value || manualOpen.value)

const c = computed(() => chapters.find((x) => x.id === props.id))
const part = computed(() => (c.value ? partOf(c.value) : null))
const partHref = computed(() => {
  if (!c.value || !part.value) return withBase('/')
  return withBase(`/${subjects[c.value.subject].dir}/#part-${part.value.key}`)
})

function toggleBox() {
  manualOpen.value = !manualOpen.value
}
</script>

<template>
  <aside
    v-if="c && part"
    class="ehr-card ehr-syllabus"
    :class="{ collapsed: !expanded }"
    aria-label="本章大纲与教材变动概览"
  >
    <div class="ehr-syllabus-head">
      <a :href="partHref" class="ehr-tag ehr-syllabus-part">{{ part.name }}</a>
      <span
        class="ehr-stars"
        :title="`考频重要度 ${c.stars}/5`"
        :aria-label="`考频重要度 ${c.stars} 星，满分 5 星`"
      >
        <span aria-hidden="true">{{ '★'.repeat(c.stars) }}{{ '☆'.repeat(5 - c.stars) }}</span>
      </span>
      <span class="ehr-tag ghost ehr-num">教材 {{ c.edition }} 版</span>
      <span v-if="c.majorChange2026" class="ehr-tag warn">2026 重点变动</span>

      <button
        type="button"
        class="ehr-syllabus-toggle"
        :aria-expanded="expanded"
        @click="toggleBox"
      >
        {{ expanded ? '收起考纲与考情 ▲' : '查看考纲与 2026 变动 ▼' }}
      </button>
    </div>

    <dl v-show="expanded" class="ehr-syllabus-dl">
      <div class="ehr-syllabus-item">
        <dt>大纲要求</dt>
        <dd>{{ c.syllabus }}</dd>
      </div>
      <div v-if="c.changes2026" class="ehr-syllabus-item">
        <dt>2026 版说明</dt>
        <dd>{{ c.changes2026 }}</dd>
      </div>
      <div class="ehr-syllabus-item">
        <dt>本章各节</dt>
        <dd>
          <ol class="ehr-section-pills">
            <li v-for="(sec, idx) in c.sections" :key="sec" class="ehr-num">
              {{ idx + 1 }}. {{ sec }}
            </li>
          </ol>
        </dd>
      </div>
    </dl>
  </aside>
</template>

<style scoped>
.ehr-syllabus {
  background-color: var(--ehr-surface-subtle);
  border-color: var(--ehr-border);
  padding: var(--ehr-s-4) var(--ehr-s-5);
}

.ehr-syllabus-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2) var(--ehr-s-3);
}

.ehr-syllabus:not(.collapsed) .ehr-syllabus-head {
  margin-bottom: var(--ehr-s-4);
}

.ehr-syllabus-part {
  text-decoration: none !important;
}

.ehr-syllabus-part:hover {
  background-color: var(--ehr-brand);
  color: var(--ehr-ink-on-accent) !important;
}

.ehr-syllabus-toggle {
  margin-left: auto;
  padding: 2px var(--ehr-s-2);
  border: none;
  background: transparent;
  color: var(--ehr-brand);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border-radius: var(--ehr-r-sm);
}

.ehr-syllabus-toggle:hover {
  background-color: var(--ehr-brand-soft);
}

.ehr-syllabus-dl {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ehr-s-3);
}

.ehr-syllabus-item {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: var(--ehr-s-2) var(--ehr-s-3);
  align-items: baseline;
}

.ehr-syllabus-item dt {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ehr-ink);
}

.ehr-syllabus-item dd {
  margin: 0;
  font-size: 14px;
  line-height: 1.72;
  color: var(--ehr-ink-2);
}

.ehr-section-pills {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ehr-s-2);
}

.ehr-section-pills li {
  padding: 2px var(--ehr-s-2);
  border-radius: var(--ehr-r-sm);
  background-color: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  font-size: 13px;
  color: var(--ehr-ink);
}

@media (max-width: 600px) {
  .ehr-syllabus-item {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
