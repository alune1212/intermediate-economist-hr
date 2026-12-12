<script setup lang="ts">
import { computed, ref, useId } from 'vue'

// 两列工资都取自本节的中位数例题，最高薪始终排在最后。
const groups = [
  { name: '九人组', salaries: [7, 8, 8, 9, 9, 9, 11, 13], highest: 88 },
  { name: '八人组', salaries: [5, 6, 6, 7, 8, 9, 10], highest: 30 }
]
const group = ref(groups[0])
const highest = ref(group.value.highest)
const selected = ref<number[]>([])
const sliderId = useId()
const salaries = computed(() => [...group.value.salaries, highest.value])
const total = computed(() => salaries.value.reduce((a, b) => a + b, 0))
const average = computed(() => total.value / salaries.value.length)
const middle = computed(() => {
  const n = salaries.value.length
  return n % 2 ? [(n + 1) / 2] : [n / 2, n / 2 + 1]
})
const centerValues = computed(() => middle.value.map(rank => salaries.value[rank - 1]))
const median = computed(() => centerValues.value.reduce((a, b) => a + b, 0) / middle.value.length)
const solved = computed(() => middle.value.every(rank => selected.value.includes(rank)))

function reset(next: typeof group.value) {
  group.value = next
  highest.value = next.highest
  selected.value = []
}

function select(rank: number) {
  if (selected.value.includes(rank)) {
    selected.value = selected.value.filter(value => value !== rank)
  } else {
    if (selected.value.length === middle.value.length) selected.value = []
    selected.value.push(rank)
  }
}
</script>

<template>
  <div class="lab-actions" role="group" aria-label="选择本节中的一组工资">
    <button
      v-for="item in groups" :key="item.name" type="button"
      :aria-pressed="group.name === item.name" @click="reset(item)"
    >{{ item.name }}</button>
    <button type="button" @click="reset(group)">还原本组</button>
  </div>
  <p>月薪从低到高排列，单位为千元。点出正中间的{{ middle.length === 1 ? '一位' : '两位' }}。</p>
  <div class="salary-sheet">
    <div class="salary-list" :class="{ even: middle.length === 2 }" role="group" aria-label="按名次选择工资">
      <button
        v-for="(salary, i) in salaries" :key="i" type="button"
        :aria-label="`第 ${i + 1} 位，月薪 ${salary} 千元`"
        :aria-pressed="selected.includes(i + 1)" @click="select(i + 1)"
      >
        <span class="lab-note">第{{ i + 1 }}位</span>
        <strong>{{ salary }}</strong>
      </button>
    </div>
  </div>
  <div class="lab-range">
    <label :for="sliderId">最高薪 {{ highest }} 千元</label>
    <input
      :id="sliderId" v-model.number="highest" type="range" :min="group.salaries.at(-1)! + 1"
      max="120" step="1" :aria-valuetext="`${highest} 千元`"
    />
  </div>
  <div class="salary-data" role="status" aria-atomic="true">
    <div class="salary-line">
      <span>均值</span>
      <span class="salary-track" aria-hidden="true"><i :style="{ width: average / 24 * 100 + '%' }" /></span>
      <strong>{{ Number(average.toFixed(2)) }} 千元</strong>
    </div>
    <div class="salary-line">
      <span>中位数</span>
      <span class="salary-track" aria-hidden="true"><i v-if="solved" :style="{ width: median / 24 * 100 + '%' }" /></span>
      <strong>{{ solved ? median + ' 千元' : '待选' }}</strong>
    </div>
    <p class="lab-feedback">
      <template v-if="solved">
        <strong v-if="middle.length === 1">第 {{ middle[0] }} 位居中，两边各有 {{ middle[0] - 1 }} 人。</strong>
        <strong v-else>第 {{ middle.join('、') }} 位居中，取（{{ centerValues.join(' + ') }}）÷ 2 = {{ median }}。</strong>
        均值用 {{ total }} ÷ {{ salaries.length }} 算出。拖动最高薪，工资总额变了，中间的位置和工资都没变。
      </template>
      <template v-else-if="selected.some(rank => !middle.includes(rank))">
        看位置，去掉选中的人后，左右两边要一样多。再点一次可取消选择。
      </template>
      <template v-else-if="selected.length">这一位选对了。另一位和他相邻，两人把这列工资分成一样长的两半。</template>
      <template v-else>从两头各划掉一人，重复几次，最后会留下谁？</template>
    </p>
  </div>
  <p class="lab-note">两组起始工资来自本节中位数例题。均值最多保留两位小数，拖动滑块只改变最高薪。</p>
</template>

<style scoped>
.salary-sheet { container-type: inline-size; }
.salary-list {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: var(--ehr-s-1);
}
.salary-list.even { grid-template-columns: repeat(8, minmax(0, 1fr)); }
.salary-list button {
  display: grid;
  justify-items: center;
  padding: var(--ehr-s-1) 0;
}
.salary-list strong { font-size: var(--ehr-fs-title-sm); }
.salary-data {
  display: grid;
  gap: var(--ehr-s-2);
}
.salary-line {
  display: grid;
  grid-template-columns: 3.5em minmax(0, 1fr) 6em;
  gap: var(--ehr-s-2);
  align-items: center;
}
.salary-line strong { text-align: right; }
.salary-track {
  background: var(--ehr-surface-subtle);
  height: var(--ehr-s-3);
}
.salary-track i {
  height: 100%;
  display: block;
  background: var(--ehr-brand);
}
.salary-line + .salary-line i { background: var(--ehr-chart-demand); }
@container (width < 30rem) {
  .salary-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .salary-list.even { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
