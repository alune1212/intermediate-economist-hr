<script setup lang="ts">
import { computed, ref, useId } from 'vue'

const limit = 2
const agreed = 6
const regularPay = 6000
const months = ref(5)
const choice = ref<number>()
const excess = computed(() => Math.max(months.value - limit, 0))
const sliderId = useId()

function status(month: number) {
  if (month > months.value) return '未履行'
  return month > limit ? '已超期' : '期内'
}
</script>

<template>
  <p>小李签了 2 年固定期限劳动合同，约定试用 6 个月，试用期月薪 5000 元，期满月薪 6000 元。</p>
  <div class="lab-range">
    <label :for="sliderId">已试用 {{ months }} 个月</label>
    <input
      :id="sliderId" v-model.number="months" type="range" min="0" :max="agreed" step="1"
      :aria-valuetext="`已试用 ${months} 个月`"
    />
  </div>
  <div class="probation-line" role="group" aria-label="约定试用期半年，按月查看履行情况">
    <div
      v-for="month in agreed" :key="month"
      :class="{ served: month <= months, excess: month <= months && month > limit }"
    >
      <strong>第{{ month }}月</strong>
      <span>{{ status(month) }}</span>
    </div>
  </div>
  <p class="lab-note">2 年合同的试用期上限是 2 个月。拖动滑块，看看从第几个月起产生赔偿金。</p>
  <p>赔偿金该用哪一个月工资作基数？</p>
  <div class="lab-actions" role="group" aria-label="选择赔偿金的月工资基数">
    <button
      v-for="salary in [5000, regularPay]" :key="salary" type="button"
      :aria-pressed="choice === salary" @click="choice = salary"
    >{{ salary }} 元</button>
  </div>
  <div role="status" aria-atomic="true">
    <p class="lab-feedback">
      <template v-if="choice">
        <strong>{{ choice === regularPay ? '选对了。' : '5000 元是试用期工资。' }}按试用期满月工资算。</strong>
        <br />
        <template v-if="excess">
          已履行超期部分为 {{ months }} − {{ limit }} = {{ excess }} 个月。
          赔偿金为 {{ regularPay }} × {{ excess }} = <strong>{{ regularPay * excess }} 元</strong>。
        </template>
        <template v-else>已履行的时间没超过法定上限，这项赔偿金为 <strong>0 元</strong>。</template>
      </template>
      <template v-else>已履行的超期部分共 {{ excess }} 个月。只约定、还没履行的月份不计入赔偿。</template>
    </p>
  </div>
  <p class="lab-note">
    违法约定由劳动行政部门责令改正。这里只算本例整月的违法试用期赔偿金。依据
    <a href="https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_0abfdd261c03417b949df19d869add8d.html" target="_blank" rel="noopener noreferrer">《劳动合同法》第十九条、第八十三条</a>。
  </p>
</template>

<style scoped>
.probation-line {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 2px;
  font-size: var(--ehr-fs-caption);
  text-align: center;
}
.probation-line div {
  display: grid;
  padding-block: var(--ehr-s-2);
  background: var(--ehr-surface-subtle);
  color: var(--ehr-ink-3);
  border-top: 3px dashed var(--ehr-border-strong);
}
.probation-line .served {
  border-top: 3px solid currentColor;
  background: var(--ehr-brand-soft);
  color: var(--ehr-brand);
}
.probation-line .excess {
  background: var(--ehr-warn-soft);
  color: var(--ehr-warn);
}
@media (max-width: 359px) {
  .probation-line { font-size: var(--ehr-fs-xs); }
}
</style>
