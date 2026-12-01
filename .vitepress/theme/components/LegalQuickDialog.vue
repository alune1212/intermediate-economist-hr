<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import {
  attachLightDismissFallback,
  cancelPendingDialogClose,
  closeModalDialog,
  openModalDialog,
  restoreOpenerFocus
} from '../dialog'

interface QuickLegalRow {
  topic: string
  figures: string
  basis: string
  tip: string
}

// 节选自 04-cheat-sheets/legal-numbers.md 的高频硬性法条数字
const QUICK_LEGAL_ROWS: QuickLegalRow[] = [
  {
    topic: '书面劳动合同订立',
    figures: '用工之日起 1 个月内订立；超 1 个月不满 1 年付 2 倍工资；满 1 年视为无固定期限',
    basis: '《劳动合同法》第 10、14、82 条',
    tip: '2 倍工资最多赔 11 个月（含已发 1 倍，另补 1 倍差额）'
  },
  {
    topic: '试用期期限与工资底线',
    figures: '3 月–1 年 ≤1 月；1–3 年 ≤2 月；3 年以上/无固定 ≤6 月；工资 ≥80% 且 ≥当地最低工资',
    basis: '《劳动合同法》第 19、20 条',
    tip: '同一单位与同一劳动者仅限约定 1 次；签满 1 年上限 2 个月，签满 3 年上限 6 个月'
  },
  {
    topic: '经济补偿金与双封顶',
    figures: '每满 1 年付 1 个月工资；6 月–1 年按 1 年；不满 6 月按半个月；超社平 3 倍按 3 倍且 ≤12 年',
    basis: '《劳动合同法》第 47 条',
    tip: '12 年封顶仅适用于月工资超当地社平工资 3 倍的高薪者；违法解除付 2N 不叠加 N'
  },
  {
    topic: '非因工医疗期六档',
    figures: '3、6、9、12、18、24 个月；累计病休周期分别为 6、12、15、18、24、30 个月',
    basis: '《企业职工患病或非因工负伤医疗期规定》',
    tip: '先看实际工龄（10 年为界），再看本单位工龄（5 年一档）；含公休日与法定节假日'
  },
  {
    topic: '加班倍数与带薪年休假',
    figures: '工作日 ≥150%、休息日 ≥200%、法定节假日 ≥300%；月计薪 21.75 天；年假 5/10/15 天',
    basis: '《劳动法》第 44 条；《职工带薪年休假条例》',
    tip: '仅休息日加班可用补休替代；未休年假按 300% 支付（含正常工资，另补 200%）'
  },
  {
    topic: '养老缴费与渐进延退',
    figures: '单位 ≤16% 进统筹、个人 8% 进账户；2025 起延退（男 60→63、女 55→58 / 50→55）；2030 起最低缴费 15→20 年',
    basis: '《社会保险法》；全国人大常委会 2024 年决定',
    tip: '弹性提前或延迟最长均 ≤3 年；跨省转移统筹按 12% 转移'
  },
  {
    topic: '工伤认定与停工留薪期',
    figures: '单位 30 日内、个人/工会 1 年内申请认定；停工留薪期一般 ≤12 个月，延长 ≤12 个月',
    basis: '《工伤保险条例》第 17、33 条',
    tip: '一次性伤残补助金 1–10 级：27/25/23/21｜18/16｜13/11/9/7 个月本人工资'
  },
  {
    topic: '劳动争议仲裁核心时限',
    figures: '时效 1 年；受理和送达各 5 个工作日，提前 5 个工作日通知开庭，答辩 10 个工作日；审限 45 个自然日（最多延长 15 个自然日）；起诉 15 日',
    basis: '《劳动争议调解仲裁法》第 27–50 条、《劳动人事争议仲裁办案规则》第 80 条',
    tip: '追索劳动报酬、工伤医疗费、经济补偿或赔偿金，单项裁决金额以当地月最低工资的 12 倍为终局上限；执行国家劳动标准的工时、休假、社保等争议也适用终局裁决。单位申请撤销须在 30 日内向中院提出'
  },
  {
    topic: '新《公司法》高频数字',
    figures: '有限公司股东 ≤50 人且 5 年内缴足；股份公司发起人 1–200 人；临时提案 ≥1%；特别决议 ≥2/3',
    basis: '新《公司法》（2024 年施行）',
    tip: '法定公积金提 10%、累计达注册资本 50% 可停提、转增留存 ≥转增前 25%'
  },
  {
    topic: '增值税与所得税税率',
    figures: '增值税 13% / 9% / 6% / 0%，小规模年销 ≤500 万、法定征收率 3%；企税 25% / 高新 15%',
    basis: '《增值税法》（2026 施行）；《企业所得税法》',
    tip: '个税综合所得 3%–45%（7 级），基本减除 6 万元/年；房产税从价 1.2% / 从租 12%'
  }
]

const dialogEl = ref<HTMLDialogElement | null>(null)
const tableWrapEl = ref<HTMLDivElement | null>(null)
const tableOverflows = ref(false)
let openerEl: HTMLElement | null = null
let detachFallback: (() => void) | null = null
let resizeObserver: ResizeObserver | null = null

function updateOverflow() {
  const wrap = tableWrapEl.value
  if (!wrap) return
  tableOverflows.value =
    wrap.scrollWidth > wrap.clientWidth + 1 || wrap.scrollHeight > wrap.clientHeight + 1
}

function open(opener?: HTMLElement | null) {
  const el = dialogEl.value
  if (!el) return
  openerEl = opener ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null)
  openModalDialog(el)
  nextTick(() => {
    updateOverflow()
  })
}

function close() {
  closeModalDialog(dialogEl.value, 'close')
}

function handleNativeClose() {
  const el = dialogEl.value
  if (!el || el.open) return
  el.returnValue = ''
  restoreOpenerFocus(openerEl)
}

function onOpenFullPage() {
  // 点击直达完整页前关闭顶层 dialog，避免路由跳转后残留模态层
  const el = dialogEl.value
  cancelPendingDialogClose(el)
  if (el?.open) {
    el.close('navigate')
  }
}

onMounted(() => {
  const el = dialogEl.value
  if (el) {
    detachFallback = attachLightDismissFallback(el, close)
  }
  if (typeof ResizeObserver !== 'undefined' && tableWrapEl.value) {
    resizeObserver = new ResizeObserver(updateOverflow)
    resizeObserver.observe(tableWrapEl.value)
    if (tableWrapEl.value.firstElementChild) {
      resizeObserver.observe(tableWrapEl.value.firstElementChild)
    }
  }
})

onBeforeUnmount(() => {
  detachFallback?.()
  detachFallback = null
  resizeObserver?.disconnect()
  resizeObserver = null
})

defineExpose({ open, close })
</script>

<template>
  <dialog
    ref="dialogEl"
    class="ehr-dialog ehr-legal-dialog"
    closedby="any"
    aria-labelledby="ehr-legal-quick-title"
    @close="handleNativeClose"
  >
    <div class="ehr-dialog-inner">
      <div class="ehr-dialog-head">
        <h1 id="ehr-legal-quick-title">法条数字高频速览</h1>
        <button type="button" class="ehr-dialog-close" aria-label="关闭弹窗" @click="close">
          <span aria-hidden="true">×</span>
        </button>
      </div>

      <p class="ehr-dialog-desc">
        节选自 2026 版《法条数字速记》高频考点，涵盖劳动合同、社保工伤、仲裁时限、新《公司法》与财税核心数字。
      </p>

      <div
        ref="tableWrapEl"
        class="ehr-table-wrap ehr-legal-table-wrap"
        role="region"
        aria-label="法条数字高频速览表"
        :tabindex="tableOverflows ? 0 : undefined"
      >
        <table>
          <thead>
            <tr>
              <th scope="col">高频事项</th>
              <th scope="col">核心数字 / 期限 / 比例</th>
              <th scope="col">法律依据</th>
              <th scope="col">易错提醒</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in QUICK_LEGAL_ROWS" :key="row.topic">
              <th scope="row" class="ehr-legal-topic">{{ row.topic }}</th>
              <td>{{ row.figures }}</td>
              <td class="ehr-legal-basis">{{ row.basis }}</td>
              <td class="ehr-legal-tip">{{ row.tip }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="ehr-dialog-actions">
        <a
          :href="withBase('/04-cheat-sheets/legal-numbers')"
          class="ehr-btn-primary ehr-btn-compact"
          @click="onOpenFullPage"
        >
          打开完整法条数字速记
        </a>
        <button type="button" class="ehr-btn-outline ehr-btn-compact" @click="close">关闭</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.ehr-legal-dialog {
  width: min(860px, calc(100% - 24px));
  overflow: hidden;
}

.ehr-legal-dialog .ehr-dialog-inner {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  max-block-size: 84dvh;
}

.ehr-legal-dialog .ehr-dialog-head,
.ehr-legal-dialog .ehr-dialog-actions {
  flex-shrink: 0;
}

.ehr-dialog-close {
  display: inline-grid;
  place-items: center;
  min-inline-size: 36px;
  min-block-size: 36px;
  border-radius: var(--ehr-r-sm);
  border: 1px solid var(--ehr-border-strong);
  background-color: var(--ehr-surface);
  color: var(--ehr-ink-2);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.ehr-dialog-close:hover {
  border-color: var(--ehr-brand);
  color: var(--ehr-brand);
  background-color: var(--ehr-brand-soft);
}

.ehr-dialog-desc {
  margin: 0 0 var(--ehr-s-4);
  font-size: 14px;
  line-height: 1.65;
  color: var(--ehr-ink-2);
  flex-shrink: 0;
}

.ehr-legal-table-wrap {
  flex: 1 1 auto;
  min-block-size: 96px;
  max-block-size: min(56dvh, 460px);
  overflow: auto;
  overscroll-behavior: contain;
  margin: 0 0 var(--ehr-s-5);
}

/* 矮视口下保持 .ehr-dialog-inner 不滚动，压缩头尾留白让表格承担唯一纵向滚动 */
@media (max-height: 500px) {
  .ehr-legal-dialog {
    max-height: calc(100dvh - 16px);
  }

  .ehr-legal-dialog .ehr-dialog-inner {
    overflow: hidden;
    max-block-size: calc(100dvh - 16px);
    padding: var(--ehr-s-3);
  }

  .ehr-legal-dialog .ehr-dialog-head {
    margin-bottom: var(--ehr-s-2);
  }

  .ehr-legal-dialog .ehr-dialog-head h1 {
    font-size: 16px;
  }

  .ehr-dialog-desc {
    display: none;
  }

  .ehr-legal-table-wrap {
    flex: 1 1 0;
    min-block-size: 0;
    max-block-size: none;
    margin-bottom: var(--ehr-s-2);
  }

  .ehr-dialog-actions {
    padding-top: var(--ehr-s-2);
    gap: var(--ehr-s-2);
  }
}

@media (max-height: 280px) {
  .ehr-legal-dialog .ehr-dialog-inner {
    padding: var(--ehr-s-2) var(--ehr-s-3);
  }

  .ehr-legal-dialog .ehr-dialog-head {
    margin-bottom: var(--ehr-s-1);
  }

  .ehr-legal-dialog .ehr-dialog-close {
    min-inline-size: 30px;
    min-block-size: 30px;
  }

  .ehr-legal-table-wrap {
    margin-bottom: var(--ehr-s-1);
  }

  .ehr-dialog-actions {
    padding-top: var(--ehr-s-1);
  }
}

.ehr-legal-table-wrap thead th {
  position: sticky;
  inset-block-start: 0;
  z-index: 3;
  background-color: var(--ehr-surface-subtle);
}

.ehr-legal-table-wrap thead th:first-child {
  inset-inline-start: 0;
  z-index: 4;
  border-inline-end: 1px solid var(--ehr-border);
}

.ehr-legal-topic {
  position: sticky;
  inset-inline-start: 0;
  z-index: 2;
  background-color: var(--ehr-surface);
  border-inline-end: 1px solid var(--ehr-border);
  font-weight: 700;
  color: var(--ehr-ink);
  white-space: nowrap;
}

.ehr-legal-basis {
  color: var(--ehr-ink-2);
  font-size: 13px;
  min-width: 140px;
}

.ehr-legal-tip {
  color: var(--ehr-ink-2);
  font-size: 13.5px;
  min-width: 180px;
}

.ehr-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ehr-s-3);
  padding-top: var(--ehr-s-3);
  border-top: 1px solid var(--ehr-border);
  flex-shrink: 0;
}
</style>
