<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { state } from '../store'
import SourceBadge from './SourceBadge.vue'

const uid = useId()
const bodyId = `${uid}-body`
const elasticSliderId = `${uid}-elastic-slider`
const inelasticSliderId = `${uid}-inelastic-slider`
const mounted = ref(false)
const tab = ref<'shift' | 'elasticity'>('shift')

onMounted(() => {
  mounted.value = true
})

const isReview = computed(() => mounted.value && state.readingMode === 'review')
const peekLab = ref(false)
const showLab = computed(() => !isReview.value || peekLab.value)

// 面板 1：供求点动、线动与价格管制
type SceneKey = 'base' | 'move_along' | 'demand_right' | 'supply_right' | 'ceiling' | 'floor'

interface Scene {
  key: SceneKey
  label: string
  dShift: number // Q = (100 + dShift) - P
  sShift: number // Q = sShift + P
  ownPrice?: number
  controlPrice?: number
  controlType?: 'ceiling' | 'floor'
  badge: string
  summary: string
  examTip: string
}

const scenes: Scene[] = [
  {
    key: 'base',
    label: '基准均衡',
    dShift: 0,
    sShift: 0,
    badge: '均衡状态 Qd = Qs',
    summary: '市场没有外部冲击时，需求曲线 D0 与供给曲线 S0 在均衡点 E0 相交：均衡价格 P* = 50 元，均衡数量 Q* = 50 件。',
    examTip: '高于均衡价会出现超额供给并迫使降价；低于均衡价会出现超额需求并推动涨价。'
  },
  {
    key: 'move_along',
    label: '自身降价（点动）',
    dShift: 0,
    sShift: 0,
    ownPrice: 35,
    badge: '仅自身价格变 → 点动线不动',
    summary: '商品自身从 50 元打折到 35 元，其他因素不变：整条需求曲线 D0 位置不动，仅观察点沿 D0 从 E0（50 件）滑向右下方的 A 点（65 件）。',
    examTip: '考题问“引起需求曲线平移的因素”时，看到“该商品自身价格变动”直接排除，它只引起需求数量的点动。'
  },
  {
    key: 'demand_right',
    label: '替代品涨价（需求右移）',
    dShift: 20,
    sShift: 0,
    badge: '非价格因素变 → 整条需求线右移',
    summary: '商品自身未调价，但对手替代品涨价（或消费者收入提高、偏好增强），同一价格下买的人变多：整条需求曲线从 D0 平移至 D1，均衡点升至 E1（P1 = 60 元，Q1 = 60 件）。',
    examTip: '供给不变、需求增加：需求曲线右移，均衡价格上升、均衡数量增加。'
  },
  {
    key: 'supply_right',
    label: '技术进步（供给右移）',
    dShift: 0,
    sShift: 20,
    badge: '非价格因素变 → 整条供给线右移',
    summary: '新工艺降低了单位生产成本（或政府发放补贴），同一售价下厂商愿意提供更多产品：整条供给曲线从 S0 平移至 S1，均衡点移至 E1（P1 = 40 元，Q1 = 60 件）。',
    examTip: '需求不变、供给增加：供给曲线右移，均衡价格下降、均衡数量增加（无论供需，增加一律向右移）。'
  },
  {
    key: 'ceiling',
    label: '最高限价（天花板）',
    dShift: 0,
    sShift: 0,
    controlPrice: 35,
    controlType: 'ceiling',
    badge: '低于均衡价 → 市场短缺（排队配给）',
    summary: '政府为保护消费者规定价格上限 P = 35 元（压在均衡价 50 元下方）：刺激消费（Qd = 65）却抑制生产（Qs = 35），产生 30 件的市场短缺缺口。',
    examTip: '后果是严重排队、黑市高价、以次充好等变相涨价；必须配合行政措施与配给制，只宜短期或局部实行。'
  },
  {
    key: 'floor',
    label: '保护价格（地板）',
    dShift: 0,
    sShift: 0,
    controlPrice: 65,
    controlType: 'floor',
    badge: '高于均衡价 → 市场过剩（政府收购）',
    summary: '政府为保护生产者（如重点粮食最低收购价）规定价格下限 P = 65 元（垫在均衡价 50 元上方）：刺激扩产（Qs = 65）却抑制购买（Qd = 35），产生 30 件的市场过剩。',
    examTip: '无配套时会出现黑市低价与变相降价；必须建立政府收购和储备系统（会增加财政支出），只宜用于少数农产品。'
  }
]

const sceneKey = ref<SceneKey>('base')
const curScene = computed(() => scenes.find((s) => s.key === sceneKey.value)!)

// SVG 坐标映射（248x212 紧凑画布，保证 320px 视口下 12 单位文字实际渲染 >= 12 CSS px）：Q in [0, 100] -> x in [36, 226]；P in [0, 100] -> y in [186, 26]
const toX = (q: number) => 36 + q * 1.9
const toY = (p: number) => 186 - p * 1.6

const eqPoint = computed(() => {
  const s = curScene.value
  const p = (100 + s.dShift - s.sShift) / 2
  const q = s.sShift + p
  return { p, q }
})

// 面板 2：需求价格弹性与总销售收入（TR = P * Q）
type GoodKey = 'elastic' | 'inelastic'
const goodKey = ref<GoodKey>('elastic')
const elasticPrice = ref(50) // 基准 P0 = 60, Q = 160 - 2P (区间 44..74)
const inelasticPrice = ref(4) // 基准 P0 = 6, Q = 98 - 3P (区间 4..8)

const goodCalc = computed(() => {
  if (goodKey.value === 'elastic') {
    const p0 = 60
    const q0 = 160 - 2 * p0 // 40
    const p1 = elasticPrice.value
    const q1 = 160 - 2 * p1
    const dq = q1 - q0
    const dp = p1 - p0
    const arcEd =
      dp === 0 ? null : Math.abs((dq / ((q0 + q1) / 2)) / (dp / ((p0 + p1) / 2))).toFixed(2)
    return {
      name: '智能洗地机（高档耐用品）',
      unitP: '百元',
      unitQ: '百台',
      unitTR: '万元',
      p0,
      q0,
      p1,
      q1,
      tr0: p0 * q0,
      tr1: p1 * q1,
      arcEd,
      maxP: 80,
      maxQ: 100,
      rule: '富有弹性（|Ed| > 1）：价格与总销售收入反方向变化，降价使销量增幅超过降价幅度，适合“薄利多销”。'
    }
  }
  const p0 = 6
  const q0 = 98 - 3 * p0 // 80
  const p1 = inelasticPrice.value
  const q1 = 98 - 3 * p1
  const dq = q1 - q0
  const dp = p1 - p0
  const arcEd =
    dp === 0 ? null : Math.abs((dq / ((q0 + q1) / 2)) / (dp / ((p0 + p1) / 2))).toFixed(2)
  return {
    name: '日常口粮大米（生活必需品）',
    unitP: '元/公斤',
    unitQ: '万公斤',
    unitTR: '万元',
    p0,
    q0,
    p1,
    q1,
    tr0: p0 * q0,
    tr1: p1 * q1,
    arcEd,
    maxP: 10,
    maxQ: 100,
    rule: '缺乏弹性（|Ed| < 1）：价格与总销售收入同方向变化，丰收降价只换来微弱销量增长，总收入反而萎缩（“谷贱伤农”）。'
  }
})

const eX = (q: number, maxQ: number) => 36 + (q / maxQ) * 194
const eY = (p: number, maxP: number) => 186 - (p / maxP) * 156
</script>

<template>
  <div class="ehr-lab" :class="{ 'is-collapsed': !showLab }">
    <div class="ehr-lab-head">
      <div class="ehr-lab-title-group">
        <span class="ehr-tag">可动图表沙盘</span>
        <strong>供求曲线、价格管制与弹性收入实验室</strong>
      </div>
      <button
        v-if="isReview"
        type="button"
        class="ehr-link-btn"
        :aria-expanded="showLab"
        :aria-controls="bodyId"
        @click="peekLab = !peekLab"
      >
        <span>{{ peekLab ? '收起沙盘' : '展开互动沙盘' }}</span>
        <span class="ehr-chevron" :class="{ open: peekLab }" aria-hidden="true" />
      </button>
    </div>

    <div
      :id="bodyId"
      class="ehr-collapsible"
      :class="{ 'is-collapsed': !showLab }"
      :inert="!showLab || undefined"
      :aria-hidden="!showLab ? 'true' : undefined"
    >
      <div class="ehr-lab-body">
        <div class="ehr-seg ehr-lab-tabs" role="group" aria-label="切换经济学实验面板">
          <button
            type="button"
            class="ehr-seg-btn"
            :class="{ active: tab === 'shift' }"
            :aria-pressed="tab === 'shift'"
            @click="tab = 'shift'"
          >
            1. 点动 / 线动与价格管制
          </button>
          <button
            type="button"
            class="ehr-seg-btn"
            :class="{ active: tab === 'elasticity' }"
            :aria-pressed="tab === 'elasticity'"
            @click="tab = 'elasticity'"
          >
            2. 弧弹性与总销售收入（薄利多销 vs 谷贱伤农）
          </button>
        </div>

        <!-- 面板 1 -->
        <div v-if="tab === 'shift'" class="ehr-lab-panel">
          <div class="ehr-lab-btns" role="group" aria-label="选择供求与价格管制场景">
            <button
              v-for="s in scenes"
              :key="s.key"
              type="button"
              class="ehr-chip"
              :class="{ active: sceneKey === s.key }"
              :aria-pressed="sceneKey === s.key"
              @click="sceneKey = s.key"
            >
              {{ s.label }}
            </button>
          </div>

          <div class="ehr-lab-stage">
            <svg role="img" viewBox="0 0 248 212" class="ehr-svg" aria-label="供求均衡与价格管制交互图">
              <!-- 坐标轴 -->
              <line x1="36" y1="14" x2="36" y2="186" stroke="var(--ehr-border-strong)" stroke-width="1.5" />
              <line x1="36" y1="186" x2="238" y2="186" stroke="var(--ehr-border-strong)" stroke-width="1.5" />
              <text x="42" y="18" font-size="12" fill="currentColor">价格 P</text>
              <text x="242" y="204" font-size="12" text-anchor="end" fill="currentColor">数量 Q</text>

              <!-- 基准 D0 与 S0（平移后保留全对比度实色虚线 >= 3:1，以线型与线宽区分新旧曲线） -->
              <line
                :x1="toX(10)"
                :y1="toY(90)"
                :x2="toX(90)"
                :y2="toY(10)"
                stroke="var(--ehr-chart-demand)"
                :stroke-dasharray="curScene.dShift ? '5 3' : undefined"
                :stroke-width="curScene.dShift ? 1.8 : 2.3"
              />
              <text :x="toX(90) + 4" :y="toY(10) + 6" font-size="12" fill="var(--ehr-chart-demand)">D0</text>

              <line
                :x1="toX(10)"
                :y1="toY(10)"
                :x2="toX(90)"
                :y2="toY(90)"
                stroke="var(--ehr-chart-supply)"
                :stroke-dasharray="curScene.sShift ? '5 3' : undefined"
                :stroke-width="curScene.sShift ? 1.8 : 2.3"
              />
              <text :x="toX(90) + 4" :y="toY(90) - 4" font-size="12" fill="var(--ehr-chart-supply)">S0</text>

              <!-- 平移后的 D1 -->
              <template v-if="curScene.dShift">
                <line :x1="toX(30)" :y1="toY(90)" :x2="toX(100)" :y2="toY(20)" stroke="var(--ehr-chart-demand-shift)" stroke-width="2.6" />
                <text x="244" :y="toY(20) - 8" font-size="12" font-weight="700" text-anchor="end" fill="var(--ehr-chart-demand-shift)">D1右移</text>
              </template>

              <!-- 平移后的 S1 -->
              <template v-if="curScene.sShift">
                <line :x1="toX(30)" :y1="toY(10)" :x2="toX(100)" :y2="toY(80)" stroke="var(--ehr-chart-supply-shift)" stroke-width="2.6" />
                <text x="244" :y="toY(80) + 12" font-size="12" font-weight="700" text-anchor="end" fill="var(--ehr-chart-supply-shift)">S1右移</text>
              </template>

              <!-- 基准均衡点 E0 -->
              <circle :cx="toX(50)" :cy="toY(50)" r="3.8" fill="var(--ehr-border-strong)" />
              <text
                :x="curScene.dShift || curScene.sShift ? toX(50) - 8 : toX(50)"
                :y="curScene.dShift ? toY(50) + 15 : toY(50) - 10"
                :text-anchor="curScene.dShift || curScene.sShift ? 'end' : 'middle'"
                font-size="12"
                fill="currentColor"
              >
                E0(50,50)
              </text>

              <!-- 新均衡点 E1 -->
              <template v-if="curScene.dShift || curScene.sShift">
                <line
                  x1="36"
                  :y1="toY(eqPoint.p)"
                  :x2="toX(eqPoint.q)"
                  :y2="toY(eqPoint.p)"
                  stroke="var(--ehr-border-strong)"
                  stroke-dasharray="3 3"
                />
                <line
                  :x1="toX(eqPoint.q)"
                  :y1="toY(eqPoint.p)"
                  :x2="toX(eqPoint.q)"
                  y2="186"
                  stroke="var(--ehr-border-strong)"
                  stroke-dasharray="3 3"
                />
                <circle :cx="toX(eqPoint.q)" :cy="toY(eqPoint.p)" r="4.6" fill="var(--ehr-chart-demand-shift)" />
                <text :x="toX(eqPoint.q) + 6" :y="curScene.dShift ? toY(eqPoint.p) - 4 : toY(eqPoint.p) + 4" font-size="12" font-weight="700" fill="var(--ehr-chart-demand-shift)">
                  E1({{ eqPoint.q }},{{ eqPoint.p }})
                </text>
              </template>

              <!-- 自身价格变动点动 -->
              <template v-if="curScene.ownPrice">
                <circle :cx="toX(100 - curScene.ownPrice)" :cy="toY(curScene.ownPrice)" r="5" fill="var(--ehr-chart-ceil)" />
                <text x="244" :y="toY(35) - 6" font-size="12" font-weight="700" text-anchor="end" fill="var(--ehr-chart-ceil)">A(65,35)</text>
              </template>

              <!-- 最高限价 / 保护价格 -->
              <template v-if="curScene.controlPrice">
                <rect
                  :x="toX(35)"
                  :y="toY(curScene.controlPrice) - 8"
                  :width="toX(65) - toX(35)"
                  height="16"
                  :fill="curScene.controlType === 'ceiling' ? 'var(--ehr-chart-ceil)' : 'var(--ehr-chart-floor)'"
                  fill-opacity="0.16"
                />
                <line
                  x1="36"
                  :y1="toY(curScene.controlPrice)"
                  x2="236"
                  :y2="toY(curScene.controlPrice)"
                  :stroke="curScene.controlType === 'ceiling' ? 'var(--ehr-chart-ceil)' : 'var(--ehr-chart-floor)'"
                  stroke-width="2"
                  stroke-dasharray="6 3"
                />
                <circle :cx="toX(35)" :cy="toY(curScene.controlPrice)" r="4" :fill="curScene.controlType === 'ceiling' ? 'var(--ehr-chart-ceil)' : 'var(--ehr-chart-floor)'" />
                <circle :cx="toX(65)" :cy="toY(curScene.controlPrice)" r="4" :fill="curScene.controlType === 'ceiling' ? 'var(--ehr-chart-ceil)' : 'var(--ehr-chart-floor)'" />
                <text
                  x="136"
                  :y="curScene.controlType === 'ceiling' ? 154 : 64"
                  text-anchor="middle"
                  font-size="12"
                  font-weight="700"
                  :fill="curScene.controlType === 'ceiling' ? 'var(--ehr-chart-ceil)' : 'var(--ehr-chart-floor)'"
                >
                  {{ curScene.controlType === 'ceiling' ? '最高限价 P=35（短缺30）' : '保护价格 P=65（过剩30）' }}
                </text>
              </template>
            </svg>

            <div class="ehr-lab-info">
              <div class="ehr-tag warn">{{ curScene.badge }}</div>
              <p>{{ curScene.summary }}</p>
              <p class="ehr-lab-tip"><strong>做题抓手：</strong>{{ curScene.examTip }}</p>
              <SourceBadge text="2026版《经济基础知识》第2章第1至3节" kind="syllabus" />
            </div>
          </div>
        </div>

        <!-- 面板 2 -->
        <div v-else class="ehr-lab-panel">
          <div class="ehr-lab-btns" role="group" aria-label="选择商品需求价格弹性类型">
            <button
              type="button"
              class="ehr-chip"
              :class="{ active: goodKey === 'elastic' }"
              :aria-pressed="goodKey === 'elastic'"
              @click="goodKey = 'elastic'"
            >
              富有弹性：智能洗地机（|Ed| &gt; 1）
            </button>
            <button
              type="button"
              class="ehr-chip"
              :class="{ active: goodKey === 'inelastic' }"
              :aria-pressed="goodKey === 'inelastic'"
              @click="goodKey = 'inelastic'"
            >
              缺乏弹性：口粮大米（|Ed| &lt; 1）
            </button>
          </div>

          <div class="ehr-lab-slider-row">
            <template v-if="goodKey === 'elastic'">
              <label :for="elasticSliderId" class="ehr-num">
                拖动调整现行售价 P1：<strong>{{ elasticPrice }} {{ goodCalc.unitP }}</strong>（原价 P0 = 60 {{ goodCalc.unitP }}）
              </label>
              <input :id="elasticSliderId" v-model.number="elasticPrice" type="range" min="44" max="74" step="2" />
            </template>
            <template v-else>
              <label :for="inelasticSliderId" class="ehr-num">
                拖动调整现行粮价 P1：<strong>{{ inelasticPrice }} {{ goodCalc.unitP }}</strong>（原价 P0 = 6 {{ goodCalc.unitP }}）
              </label>
              <input :id="inelasticSliderId" v-model.number="inelasticPrice" type="range" min="4" max="8" step="0.5" />
            </template>
          </div>

          <div class="ehr-lab-stage">
            <svg role="img" viewBox="0 0 248 212" class="ehr-svg" aria-label="需求价格弹性与总销售收入面积图">
              <line x1="36" y1="14" x2="36" y2="186" stroke="var(--ehr-border-strong)" stroke-width="1.5" />
              <line x1="36" y1="186" x2="238" y2="186" stroke="var(--ehr-border-strong)" stroke-width="1.5" />
              <text x="42" y="18" font-size="12" fill="currentColor">价格 P</text>
              <text x="242" y="204" font-size="12" text-anchor="end" fill="currentColor">销量 Q</text>

              <!-- 原总收入矩形 P0 * Q0 -->
              <rect
                x="36"
                :y="eY(goodCalc.p0, goodCalc.maxP)"
                :width="eX(goodCalc.q0, goodCalc.maxQ) - 36"
                :height="186 - eY(goodCalc.p0, goodCalc.maxP)"
                fill="currentColor"
                fill-opacity="0.08"
                stroke="var(--ehr-border-strong)"
                stroke-dasharray="4 3"
              />

              <!-- 新总收入矩形 P1 * Q1 -->
              <rect
                x="36"
                :y="eY(goodCalc.p1, goodCalc.maxP)"
                :width="eX(goodCalc.q1, goodCalc.maxQ) - 36"
                :height="186 - eY(goodCalc.p1, goodCalc.maxP)"
                :fill="goodCalc.tr1 >= goodCalc.tr0 ? 'var(--ehr-chart-gain)' : 'var(--ehr-chart-ceil)'"
                fill-opacity="0.2"
                :stroke="goodCalc.tr1 >= goodCalc.tr0 ? 'var(--ehr-chart-gain)' : 'var(--ehr-chart-ceil)'"
                stroke-width="1.8"
              />

              <!-- 需求曲线 -->
              <line
                v-if="goodKey === 'elastic'"
                :x1="eX(12, 100)"
                :y1="eY(74, 80)"
                :x2="eX(76, 100)"
                :y2="eY(42, 80)"
                stroke="var(--ehr-chart-demand-shift)"
                stroke-width="2.5"
              />
              <line
                v-else
                :x1="eX(71, 100)"
                :y1="eY(9, 10)"
                :x2="eX(89, 100)"
                :y2="eY(3, 10)"
                stroke="var(--ehr-chart-demand-shift)"
                stroke-width="2.5"
              />

              <circle :cx="eX(goodCalc.q0, goodCalc.maxQ)" :cy="eY(goodCalc.p0, goodCalc.maxP)" r="4" fill="var(--ehr-border-strong)" />
              <circle
                :cx="eX(goodCalc.q1, goodCalc.maxQ)"
                :cy="eY(goodCalc.p1, goodCalc.maxP)"
                r="5"
                :fill="goodCalc.tr1 >= goodCalc.tr0 ? 'var(--ehr-chart-gain)' : 'var(--ehr-chart-ceil)'"
              />
            </svg>

            <div class="ehr-lab-info">
              <div class="ehr-lab-info-badges">
                <span class="ehr-tag">{{ goodCalc.name }}</span>
                <span class="ehr-tag ghost ehr-num">
                  {{ goodCalc.arcEd !== null ? `弧弹性 |Ed| ≈ ${goodCalc.arcEd}` : '未调价，无法计算弧弹性' }}
                </span>
              </div>
              <p>
                调价前：<code>P0 = {{ goodCalc.p0 }}</code>，<code>Q0 = {{ goodCalc.q0 }}</code> → 总收入
                <strong>{{ goodCalc.tr0 }} {{ goodCalc.unitTR }}</strong><br />
                调价后：<code>P1 = {{ goodCalc.p1 }}</code>，<code>Q1 = {{ goodCalc.q1 }}</code> → 总收入
                <strong :class="goodCalc.tr1 > goodCalc.tr0 ? 'ehr-text-ok' : goodCalc.tr1 < goodCalc.tr0 ? 'ehr-text-bad' : ''">
                  {{ goodCalc.tr1 }} {{ goodCalc.unitTR }}
                  <template v-if="goodCalc.tr1 > goodCalc.tr0">（增收 +{{ (goodCalc.tr1 - goodCalc.tr0).toFixed(0) }}）</template>
                  <template v-else-if="goodCalc.tr1 < goodCalc.tr0">（减收 {{ (goodCalc.tr1 - goodCalc.tr0).toFixed(0) }}）</template>
                  <template v-else>（未调价，两期总收入相等）</template>
                </strong>
              </p>
              <p class="ehr-lab-tip">{{ goodCalc.rule }}</p>
              <SourceBadge text="2026版《经济基础知识》第2章第4节（弧弹性中点公式与总销售收入）" kind="syllabus" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
