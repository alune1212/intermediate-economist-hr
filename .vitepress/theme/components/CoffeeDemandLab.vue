<script setup lang="ts">
import { computed, ref } from 'vue'

const scenarios = [
  {
    label: '咖啡降价',
    prompt: '冰美式从 18 元降到 14 元。其他条件不变，顾客愿意多买几杯。图上该怎么改？',
    answer: '点动',
    reason: '咖啡自己的价格降了。顺着原来的需求曲线，从 A 走到右下方的 B，需求量增加。',
    description: 'B 在原曲线上，价格降到 14 元，需求量从 Q₀ 增至 Q₁。',
    x: 179,
    y: 138
  },
  {
    label: '果茶涨价',
    prompt: '对街的果茶涨了 5 元，冰美式仍卖 18 元。一些顾客改买咖啡。图上该怎么改？',
    answer: '线动',
    reason: '果茶是替代品。咖啡仍卖 18 元，顾客却愿意买得更多。整条需求曲线右移，B 在新曲线上。',
    description: '需求曲线向右平移，B 与 A 同为 18 元，需求量从 Q₀ 增至 Q₁。',
    x: 187,
    y: 73
  }
]
const index = ref(0)
const scene = computed(() => scenarios[index.value])
const prediction = ref('')
const shifted = computed(() => prediction.value && scene.value.answer === '线动')
const description = computed(() =>
  '咖啡需求曲线。起点 A 的价格为 18 元，需求量为 Q₀。' +
  (prediction.value ? scene.value.description : '')
)

function switchScene(next: number) {
  index.value = next
  prediction.value = ''
}
</script>

<template>
  <div class="lab-actions" role="group" aria-label="选择一种价格变化">
    <button
      v-for="(item, i) in scenarios" :key="item.label" type="button"
      :aria-pressed="index === i" @click="switchScene(i)"
    >{{ item.label }}</button>
  </div>
  <p>{{ scene.prompt }}</p>
  <div class="coffee-plot">
    <svg viewBox="0 0 320 210" role="img" :aria-label="description">
      <path d="M40 26V178H309 M35 32L40 26L45 32 M303 173L309 178L303 183" stroke="currentColor" stroke-width="1.5" fill="none" />
      <text x="7" y="16">咖啡单价（元）</text>
      <text x="224" y="201">需求量（杯）</text>
      <g fill="none" stroke="currentColor" stroke-dasharray="4 4">
        <path d="M40 73H114V178" />
        <path v-if="prediction" :d="`M40 ${scene.y}H${scene.x}V178`" />
      </g>
      <g text-anchor="middle">
        <text x="21" y="78">18</text>
        <text x="114" y="199">Q₀</text>
        <text v-if="prediction && !shifted" x="21" y="143">14</text>
        <text v-if="prediction" :x="scene.x" y="199">Q₁</text>
      </g>
      <path d="M73 32L200 159" stroke="var(--ehr-chart-demand)" stroke-width="3" />
      <text x="53" y="45">D₀</text>
      <circle cx="114" cy="73" r="5" fill="var(--ehr-chart-demand)" />
      <text x="122" y="65">A</text>
      <g v-if="shifted">
        <path d="M146 32L273 159" stroke="var(--ehr-brand)" stroke-width="3" stroke-dasharray="9 4" />
        <text x="159" y="38">D₁</text>
        <path d="M158 111H218L210 105 M218 111L210 117" fill="none" stroke="currentColor" stroke-width="2" />
      </g>
      <g v-if="prediction">
        <circle :cx="scene.x" :cy="scene.y" r="6" fill="var(--ehr-brand)" />
        <text :x="scene.x + 9" :y="scene.y - 7">B</text>
      </g>
    </svg>
    <div>
      <div class="lab-actions" role="group" aria-label="预测咖啡需求曲线的变化">
        <button
          v-for="choice in ['点动', '线动']" :key="choice" type="button"
          :aria-pressed="prediction === choice" @click="prediction = choice"
        >{{ choice }}</button>
      </div>
      <div role="status" aria-atomic="true">
        <p v-if="prediction" class="lab-feedback">
          <strong>{{ prediction === scene.answer ? '猜对了' : '再看价格' }}，这里是{{ scene.answer }}。</strong>
          {{ scene.reason }}
        </p>
        <p v-else class="lab-note">先选一个答案，再看 B 落在哪里。</p>
      </div>
    </div>
  </div>
  <p class="lab-note">按本节咖啡店案例分开比较两次变化。图中只看方向，后面的供求沙盘另用一组演示数据。</p>
</template>

<style scoped>
.coffee-plot {
  display: grid;
  gap: var(--ehr-s-3);
  align-items: center;
}
.coffee-plot svg {
  width: 100%;
  margin-inline: auto;
  max-width: 360px;
  font-size: 15px;
  fill: var(--ehr-ink-2);
  color: var(--ehr-ink-3);
}
.coffee-plot [role="status"] {
  margin-block-start: var(--ehr-s-3);
}
@media (min-width: 768px) {
  .coffee-plot { grid-template-columns: minmax(0, 1.25fr) 1fr; }
}
</style>
