<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { state, loadState } from '../store'
import SourceBadge from './SourceBadge.vue'

const mounted = ref(false)
const tab = ref<'shift' | 'elasticity'>('shift')

onMounted(() => {
  loadState()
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

// SVG 坐标映射：Q in [0, 100] -> x in [48, 308]；P in [0, 100] -> y in [210, 20]
const toX = (q: number) => 48 + q * 2.6
const toY = (p: number) => 210 - p * 1.9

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
    const arcEd = dp === 0 ? 2.0 : Math.abs((dq / ((q0 + q1) / 2)) / (dp / ((p0 + p1) / 2)))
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
      arcEd: arcEd.toFixed(2),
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
  const arcEd = dp === 0 ? 0.23 : Math.abs((dq / ((q0 + q1) / 2)) / (dp / ((p0 + p1) / 2)))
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
    arcEd: arcEd.toFixed(2),
    maxP: 10,
    maxQ: 100,
    rule: '缺乏弹性（|Ed| < 1）：价格与总销售收入同方向变化，丰收降价只换来微弱销量增长，总收入反而萎缩（“谷贱伤农”）。'
  }
})

const eX = (q: number, maxQ: number) => 48 + (q / maxQ) * 260
const eY = (p: number, maxP: number) => 210 - (p / maxP) * 185
</script>

<template>
  <div class="ehr-lab">
    <div class="ehr-lab-head">
      <div class="ehr-lab-title-group">
        <span class="ehr-tag">可动图表沙盘</span>
        <strong>供求曲线、价格管制与弹性收入实验室</strong>
      </div>
      <button v-if="isReview" type="button" class="ehr-link-btn" @click="peekLab = !peekLab">
        {{ peekLab ? '收起沙盘 ▲' : '展开互动沙盘 ▼' }}
      </button>
    </div>

    <div v-show="showLab" class="ehr-lab-body">
      <div class="ehr-seg ehr-lab-tabs">
        <button type="button" class="ehr-seg-btn" :class="{ active: tab === 'shift' }" @click="tab = 'shift'">
          1. 点动 / 线动与价格管制
        </button>
        <button type="button" class="ehr-seg-btn" :class="{ active: tab === 'elasticity' }" @click="tab = 'elasticity'">
          2. 弧弹性与总销售收入（薄利多销 vs 谷贱伤农）
        </button>
      </div>

      <!-- 面板 1 -->
      <div v-if="tab === 'shift'" class="ehr-lab-panel">
        <div class="ehr-lab-btns">
          <button
            v-for="s in scenes"
            :key="s.key"
            type="button"
            class="ehr-chip"
            :class="{ active: sceneKey === s.key }"
            @click="sceneKey = s.key"
          >
            {{ s.label }}
          </button>
        </div>

        <div class="ehr-lab-stage">
          <svg viewBox="0 0 340 240" class="ehr-svg" aria-label="供求均衡与价格管制交互图">
            <!-- 坐标轴 -->
            <line x1="48" y1="15" x2="48" y2="210" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" />
            <line x1="48" y1="210" x2="320" y2="210" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" />
            <text x="14" y="26" font-size="11" fill="currentColor">价格 P</text>
            <text x="278" y="230" font-size="11" fill="currentColor">数量 Q</text>

            <!-- 基准 D0 与 S0 -->
            <line
              :x1="toX(10)"
              :y1="toY(90)"
              :x2="toX(90)"
              :y2="toY(10)"
              stroke="#0d9488"
              :stroke-opacity="curScene.dShift ? 0.32 : 0.95"
              :stroke-dasharray="curScene.dShift ? '4 3' : undefined"
              stroke-width="2.2"
            />
            <text :x="toX(88)" :y="toY(14)" font-size="11" fill="#0d9488">D0</text>

            <line
              :x1="toX(10)"
              :y1="toY(10)"
              :x2="toX(90)"
              :y2="toY(90)"
              stroke="#d97706"
              :stroke-opacity="curScene.sShift ? 0.32 : 0.95"
              :stroke-dasharray="curScene.sShift ? '4 3' : undefined"
              stroke-width="2.2"
            />
            <text :x="toX(88)" :y="toY(88)" font-size="11" fill="#d97706">S0</text>

            <!-- 平移后的 D1 -->
            <template v-if="curScene.dShift">
              <line :x1="toX(30)" :y1="toY(90)" :x2="toX(100)" :y2="toY(20)" stroke="#0f766e" stroke-width="2.6" />
              <text :x="toX(96)" :y="toY(25)" font-size="11" font-weight="700" fill="#0f766e">D1（右移）</text>
            </template>

            <!-- 平移后的 S1 -->
            <template v-if="curScene.sShift">
              <line :x1="toX(30)" :y1="toY(10)" :x2="toX(100)" :y2="toY(80)" stroke="#b45309" stroke-width="2.6" />
              <text :x="toX(92)" :y="toY(83)" font-size="11" font-weight="700" fill="#b45309">S1（右移）</text>
            </template>

            <!-- 基准均衡点 E0 -->
            <circle :cx="toX(50)" :cy="toY(50)" r="4" fill="currentColor" fill-opacity="0.55" />
            <text :x="toX(50) + 6" :y="toY(50) - 5" font-size="11" fill="currentColor">E0(50,50)</text>

            <!-- 新均衡点 E1 -->
            <template v-if="curScene.dShift || curScene.sShift">
              <line
                :x1="48"
                :y1="toY(eqPoint.p)"
                :x2="toX(eqPoint.q)"
                :y2="toY(eqPoint.p)"
                stroke="currentColor"
                stroke-opacity="0.3"
                stroke-dasharray="3 3"
              />
              <line
                :x1="toX(eqPoint.q)"
                :y1="toY(eqPoint.p)"
                :x2="toX(eqPoint.q)"
                :y2="210"
                stroke="currentColor"
                stroke-opacity="0.3"
                stroke-dasharray="3 3"
              />
              <circle :cx="toX(eqPoint.q)" :cy="toY(eqPoint.p)" r="5" fill="#0f766e" />
              <text :x="toX(eqPoint.q) + 6" :y="toY(eqPoint.p) + 4" font-size="11" font-weight="700" fill="#0f766e">
                E1({{ eqPoint.q }},{{ eqPoint.p }})
              </text>
            </template>

            <!-- 自身价格变动点动 -->
            <template v-if="curScene.ownPrice">
              <circle :cx="toX(100 - curScene.ownPrice)" :cy="toY(curScene.ownPrice)" r="5.5" fill="#dc2626" />
              <text :x="toX(65) + 6" :y="toY(35) - 4" font-size="11" font-weight="700" fill="#dc2626">A(Qd=65, P=35)</text>
            </template>

            <!-- 最高限价 / 保护价格 -->
            <template v-if="curScene.controlPrice">
              <rect
                :x="toX(35)"
                :y="toY(curScene.controlPrice) - 10"
                :width="toX(65) - toX(35)"
                height="20"
                :fill="curScene.controlType === 'ceiling' ? '#dc2626' : '#2563eb'"
                fill-opacity="0.16"
              />
              <line
                x1="48"
                :y1="toY(curScene.controlPrice)"
                x2="314"
                :y2="toY(curScene.controlPrice)"
                :stroke="curScene.controlType === 'ceiling' ? '#dc2626' : '#2563eb'"
                stroke-width="2.2"
                stroke-dasharray="6 3"
              />
              <circle :cx="toX(35)" :cy="toY(curScene.controlPrice)" r="4.5" :fill="curScene.controlType === 'ceiling' ? '#dc2626' : '#2563eb'" />
              <circle :cx="toX(65)" :cy="toY(curScene.controlPrice)" r="4.5" :fill="curScene.controlType === 'ceiling' ? '#dc2626' : '#2563eb'" />
              <text
                :x="toX(36)"
                :y="toY(curScene.controlPrice) + (curScene.controlType === 'ceiling' ? 16 : -8)"
                font-size="11"
                font-weight="700"
                :fill="curScene.controlType === 'ceiling' ? '#dc2626' : '#2563eb'"
              >
                {{ curScene.controlType === 'ceiling' ? '最高限价 P=35 → 短缺缺口 30' : '保护价格 P=65 → 过剩缺口 30' }}
              </text>
            </template>
          </svg>

          <div class="ehr-lab-info">
            <div class="ehr-tag warn">{{ curScene.badge }}</div>
            <p>{{ curScene.summary }}</p>
            <p class="ehr-lab-tip"><strong>做题抓手：</strong>{{ curScene.examTip }}</p>
            <SourceBadge text="2026版《经济基础知识》第2章第1—3节" kind="syllabus" />
          </div>
        </div>
      </div>

      <!-- 面板 2 -->
      <div v-else class="ehr-lab-panel">
        <div class="ehr-lab-btns">
          <button type="button" class="ehr-chip" :class="{ active: goodKey === 'elastic' }" @click="goodKey = 'elastic'">
            富有弹性：智能洗地机（|Ed| &gt; 1）
          </button>
          <button type="button" class="ehr-chip" :class="{ active: goodKey === 'inelastic' }" @click="goodKey = 'inelastic'">
            缺乏弹性：口粮大米（|Ed| &lt; 1）
          </button>
        </div>

        <div class="ehr-lab-slider-row">
          <template v-if="goodKey === 'elastic'">
            <label>
              拖动调整现行售价 P1：<strong>{{ elasticPrice }} {{ goodCalc.unitP }}</strong>（原价 P0 = 60 {{ goodCalc.unitP }}）
            </label>
            <input v-model.number="elasticPrice" type="range" min="44" max="74" step="2" />
          </template>
          <template v-else>
            <label>
              拖动调整现行粮价 P1：<strong>{{ inelasticPrice }} {{ goodCalc.unitP }}</strong>（原价 P0 = 6 {{ goodCalc.unitP }}）
            </label>
            <input v-model.number="inelasticPrice" type="range" min="4" max="8" step="0.5" />
          </template>
        </div>

        <div class="ehr-lab-stage">
          <svg viewBox="0 0 340 240" class="ehr-svg" aria-label="需求价格弹性与总销售收入面积图">
            <line x1="48" y1="15" x2="48" y2="210" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" />
            <line x1="48" y1="210" x2="320" y2="210" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" />
            <text x="14" y="26" font-size="11" fill="currentColor">价格 P</text>
            <text x="278" y="230" font-size="11" fill="currentColor">销量 Q</text>

            <!-- 原总收入矩形 P0 * Q0 -->
            <rect
              x="48"
              :y="eY(goodCalc.p0, goodCalc.maxP)"
              :width="eX(goodCalc.q0, goodCalc.maxQ) - 48"
              :height="210 - eY(goodCalc.p0, goodCalc.maxP)"
              fill="currentColor"
              fill-opacity="0.08"
              stroke="currentColor"
              stroke-opacity="0.4"
              stroke-dasharray="4 3"
            />

            <!-- 新总收入矩形 P1 * Q1 -->
            <rect
              x="48"
              :y="eY(goodCalc.p1, goodCalc.maxP)"
              :width="eX(goodCalc.q1, goodCalc.maxQ) - 48"
              :height="210 - eY(goodCalc.p1, goodCalc.maxP)"
              :fill="goodCalc.tr1 >= goodCalc.tr0 ? '#16a34a' : '#dc2626'"
              fill-opacity="0.2"
              :stroke="goodCalc.tr1 >= goodCalc.tr0 ? '#16a34a' : '#dc2626'"
              stroke-width="1.8"
            />

            <!-- 需求曲线 -->
            <line
              v-if="goodKey === 'elastic'"
              :x1="eX(12, 100)"
              :y1="eY(74, 80)"
              :x2="eX(76, 100)"
              :y2="eY(42, 80)"
              stroke="#0f766e"
              stroke-width="2.5"
            />
            <line
              v-else
              :x1="eX(71, 100)"
              :y1="eY(9, 10)"
              :x2="eX(89, 100)"
              :y2="eY(3, 10)"
              stroke="#0f766e"
              stroke-width="2.5"
            />

            <circle :cx="eX(goodCalc.q0, goodCalc.maxQ)" :cy="eY(goodCalc.p0, goodCalc.maxP)" r="4" fill="currentColor" fill-opacity="0.55" />
            <circle
              :cx="eX(goodCalc.q1, goodCalc.maxQ)"
              :cy="eY(goodCalc.p1, goodCalc.maxP)"
              r="5"
              :fill="goodCalc.tr1 >= goodCalc.tr0 ? '#16a34a' : '#dc2626'"
            />
          </svg>

          <div class="ehr-lab-info">
            <div class="ehr-tag">{{ goodCalc.name }} · 弧弹性 |Ed| ≈ {{ goodCalc.arcEd }}</div>
            <p>
              调价前：<code>P0 = {{ goodCalc.p0 }}</code>，<code>Q0 = {{ goodCalc.q0 }}</code> → 总收入
              <strong>{{ goodCalc.tr0 }} {{ goodCalc.unitTR }}</strong><br />
              调价后：<code>P1 = {{ goodCalc.p1 }}</code>，<code>Q1 = {{ goodCalc.q1 }}</code> → 总收入
              <strong :class="goodCalc.tr1 > goodCalc.tr0 ? 'ehr-text-ok' : goodCalc.tr1 < goodCalc.tr0 ? 'ehr-text-bad' : ''">
                {{ goodCalc.tr1 }} {{ goodCalc.unitTR }}
                <template v-if="goodCalc.tr1 > goodCalc.tr0">（增收 +{{ (goodCalc.tr1 - goodCalc.tr0).toFixed(0) }}）</template>
                <template v-else-if="goodCalc.tr1 < goodCalc.tr0">（减收 {{ (goodCalc.tr1 - goodCalc.tr0).toFixed(0) }}）</template>
                <template v-else>（未调价）</template>
              </strong>
            </p>
            <p class="ehr-lab-tip">{{ goodCalc.rule }}</p>
            <SourceBadge text="2026版《经济基础知识》第2章第4节（弧弹性中点公式与总销售收入）" kind="syllabus" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
