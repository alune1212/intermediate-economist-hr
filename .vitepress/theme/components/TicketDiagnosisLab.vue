<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'

const factors = ['环境', '能力', '激励'] as const
type Factor = typeof factors[number]
const clues = [
  {
    name: '审批记录',
    evidence: '小吴把赔付金额填对了，提交时系统却提示“当前账号没有审批权限”。同事用自己的账号能提交。',
    answer: '环境',
    feedback: {
      环境: '账号权限属于工作条件。先核对岗位授权，按流程开通权限。',
      能力: '他已填对金额。即使再练十次，系统仍会拒绝提交。',
      激励: '他已经点了提交。再想拿奖，账号也不会自动获得权限。'
    }
  },
  {
    name: '操作回放',
    evidence: '开通权限后，小吴找不到旧工单。师傅在同一账号下演示跨月查询，立刻找到了。换个工单让小吴试，他又忘了改日期范围。',
    answer: '能力',
    feedback: {
      环境: '同一账号可以查到记录。留意两个人的操作有什么不同。',
      能力: '他还没掌握检索方法。换几个不同月份的工单，让他独立练习。',
      激励: '小吴愿意再试，出错的地方是日期筛选。'
    }
  },
  {
    name: '换个条件',
    evidence: '假设小吴已经能独立处理疑难单，权限也齐了。评奖改为只看结单数，他想拿奖，便专挑几分钟就能办完的小单。',
    answer: '激励',
    feedback: {
      环境: '权限齐全，疑难单也能接。哪条评奖规则改变了他的选择？',
      能力: '小吴已经能处理疑难单。想想挑简单的工单能让他得到什么。',
      激励: '小吴想拿奖，按件评奖让他把精力花在了简单工单上。可以把难度和解决质量也算进去。'
    }
  }
] as const
const step = ref(0)
const answer = ref<Factor>()
const clue = computed(() => clues[step.value])
const correct = computed(() => answer.value === clue.value.answer)
const last = computed(() => step.value === clues.length - 1)
const prompt = ref<HTMLElement>()

async function advance() {
  step.value = last.value ? 0 : step.value + 1
  answer.value = undefined
  await nextTick()
  prompt.value?.focus()
}
</script>

<template>
  <div ref="prompt" class="ticket-clue" tabindex="-1">
    <div class="ticket-header">
      <strong>{{ clue.name }}</strong>
      <span class="lab-note">线索 {{ step + 1 }} / {{ clues.length }}</span>
    </div>
    <p>{{ clue.evidence }}</p>
  </div>
  <p>这条线索最直接指向哪个因素？</p>
  <div class="lab-actions" role="group" aria-label="判断影响绩效的因素">
    <button
      v-for="factor in factors" :key="factor" type="button"
      :aria-pressed="factor === answer" @click="answer = factor"
    >{{ factor }}</button>
  </div>
  <div role="status" aria-atomic="true">
    <p v-if="answer" class="lab-feedback">
      <strong>{{ correct ? '判断正确。' : '再看一次记录。' }}</strong>{{ clue.feedback[answer] }}
    </p>
    <p v-else class="lab-note">找出影响最直接的因素，{{ last ? '完成诊断。' : '再看下一条线索。' }}</p>
  </div>
  <template v-if="correct">
    <p v-if="last">小吴最初缺权限，也缺检索技能。最后的假设改变了评奖规则，才让他把精力转向简单工单。</p>
    <div class="lab-actions">
      <button type="button" @click="advance">{{ last ? '重新诊断' : '查看下一条线索' }}</button>
    </div>
  </template>
  <p class="lab-note">依据本节绩效函数改编。前两条取自小吴的案例，第三条是对照练习。</p>
</template>

<style scoped>
.ticket-clue {
  padding: var(--ehr-s-3);
  background: var(--ehr-surface-subtle);
  border-radius: var(--ehr-r-sm);
  scroll-margin-top: var(--ehr-sticky-offset);
}
.ticket-clue:focus-visible {
  outline: 2px solid var(--ehr-brand);
  outline-offset: 3px;
}
.ticket-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--ehr-s-2);
  margin-bottom: var(--ehr-s-2);
}
</style>
