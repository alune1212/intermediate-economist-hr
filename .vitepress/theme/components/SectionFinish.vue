<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { chapters } from '../../data/chapters'
import { getProgress, saveSection, setRevisit, state } from '../store'
import { nextReviewDate } from '../study'
import { emptyProgress } from '../study-state'
import { studyDate } from '../study-clock'

const props = defineProps<{ id: string; section: number }>()
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const rec = computed(() => mounted.value ? getProgress(props.id) : emptyProgress())
const here = computed(() => rec.value.status !== 'todo' && rec.value.bookmark?.section === props.section)
const date = computed(() => nextReviewDate(rec.value))
const revisit = computed(() => mounted.value && state.revisit?.[props.id + ':' + props.section])
const next = computed(() => chapters.find(c => c.id === props.id)?.sections[props.section])
function saveAndContinue(event: MouseEvent) {
  if (!here.value && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    saveSection(props.id, props.section)
  }
}
</script>

<template>
  <div class="ehr-stop">
    <div class="ehr-stop-actions">
      <button type="button" class="ehr-btn-primary" :disabled="here" @click="saveSection(id, section)">
        {{ here ? '已保存到这里' : rec.firstDate ? '保存到这里' : '记到这里，后天复习' }}
      </button>
      <a :href="next ? '#section-' + (section + 1) : '#自测题'" @click="saveAndContinue">
        {{ here ? '' : '保存并' }}{{ next ? '读下一节 · ' + next : '做章末自测' }}
      </a>
    </div>
    <div v-if="here || revisit" class="ehr-stop-note" role="status">
      <span v-if="here">已学到第 {{ section }} 节。<template v-if="date">本章{{ date <= studyDate ? '待复习' : '下次复习' }} {{ date }}</template><template v-else>本章三次复习都已打卡。</template></span>
      <span v-if="revisit">本节另约在 {{ revisit }} 再练。</span>
      <button type="button" class="ehr-link-btn" @click="setRevisit(id, section, !revisit)">
        {{ revisit ? '取消加练' : '明天再练这一节' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.ehr-stop {
  padding-block: var(--ehr-s-4);
  margin-block: var(--ehr-s-6);
  border-block: 1px solid var(--ehr-border);
}
.ehr-stop-actions, .ehr-stop-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ehr-s-2) var(--ehr-s-4);
}
.ehr-stop-actions button:disabled {
  background: var(--ehr-ok-soft);
  color: var(--ehr-ok);
  border-color: var(--ehr-ok-border);
  cursor: default;
}
.ehr-stop-note {
  margin-top: var(--ehr-s-2);
  color: var(--ehr-ink-2);
  font-size: var(--ehr-fs-sm);
}
</style>
