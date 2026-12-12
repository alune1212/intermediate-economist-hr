<script lang="ts">
type Entry = [number: number, name: string, left: string, leftHint: string,
  right: string, rightHint: string, terms?: string]

// 表号与题目解析、讲义锚点共用，调整编排时保留原号。
const entries: Entry[] = [
  [1, '供求曲线', '点动', '只有本品价格变，点沿原曲线走。', '线动', '偏好、成本等条件变，整条曲线移。', '需求量变动 供给量变动 需求变动 供给变动'],
  [2, '限价与保价', '最高限价', '低于均衡价时，供不应求。', '保护价格', '高于均衡价时，供过于求。', '短缺 过剩 最低限价'],
  [3, '需求价格弹性与收入', '富有弹性', '降价后，销量增幅足以让总收入上升。', '缺乏弹性', '降价后，总收入下降。', '薄利多销'],
  [4, '四种市场结构', '完全竞争', '卖家多，产品没有差别。', '垄断竞争', '卖家也多，产品有差别。', '完全垄断 寡头垄断'],
  [5, '市场失灵与干预', '外部性', '影响落在交易双方之外的人身上。', '信息不对称', '交易一方知道得比另一方多。', '公共物品 垄断'],
  [6, 'GDP 与 GNI', '国内生产总值', '看常住单位在境内创造的增加值。', '国民总收入', '看常住单位获得的初次分配收入。'],
  [7, '经济周期与指标', '先行指标', '先于经济变化，帮助预测。', '滞后指标', '晚于经济变化，帮助确认。', '一致指标 长周期 中周期 短周期'],
  [8, '公共物品与融资', '纯公共物品', '如国防，多一人享用不挤占他人。', '准公共物品', '如收费公路，可收费，也可能拥堵。', '生产'],
  [9, '财政支出', '购买性支出', '政府花钱换来商品或服务。', '转移性支出', '政府转给受益人，无直接对价。'],
  [10, '税收分类', '从价税', '按课税对象的价值计税。', '从量税', '按重量、件数等数量计税。', '直接税 间接税 价内税 价外税'],
  [11, '财政与货币政策', '财政政策', '政府调整税收或财政支出。', '货币政策', '央行调整存款准备金率等。', '公开市场操作 再贴现'],
  [12, '货币需求理论', '费雪', '从交易入手，看货币流通速度。', '剑桥学派', '从持币入手，看人们愿意留多少现金。', '凯恩斯 弗里德曼 数量说 流动性偏好'],
  [13, '集中趋势与离散程度', '集中趋势', '用均值、中位数等找中心。', '离散程度', '用方差、标准差等看数据有多分散。', '众数 离散系数'],
  [14, '概率抽样', '分层抽样', '每层都抽一部分。', '整群抽样', '抽中哪一群，就调查这群的全部个体。', '简单随机抽样 系统抽样 多阶段抽样 等距抽样'],
  [15, '会计计量属性', '历史成本', '取得资产时实际花了多少？', '重置成本', '今天再买相同或相似资产要花多少？', '公允价值 现值 可变现净值'],
  [16, '物权与债权', '物权', '权利人直接支配特定的物。', '债权', '权利人可请求特定的人履行义务。', '所有权 用益物权 担保物权 抵押 质押 留置'],
  [17, '合同订立与效力', '要约', '条件明确，对方承诺后发出人受约束。', '要约邀请', '希望对方向自己发出要约。', '无效合同 可撤销合同 效力待定合同'],
  [18, '两类公司的区别', '有限责任公司', '股东责任以认缴的出资额为限。', '股份有限公司', '股东责任以认购的股份为限。', '公司法 股东 发起人 注册资本'],
  [19, '劳动合同解除', '过错性解除', '例如劳动者严重违反规章制度。', '非过错性解除', '例如不能胜任工作，培训或调岗后仍不能胜任。', '辞职 协商解除 经济性裁员'],
  [20, '补偿金、赔偿金与违约金', '经济补偿金', '如单位提出并与劳动者协商一致解除。', '违法解除赔偿金', '单位违法解除且依法应赔时，按经济补偿标准的两倍算。'],
  [21, '派遣、非全日制与外包', '劳务派遣', '用工单位直接安排被派遣者的工作。', '劳务外包', '承包方安排人员，发包方验收成果。'],
  [22, '工伤认定', '应当认定', '例如职工患职业病。', '视同工伤', '例如在抢险救灾等维护公共利益的活动中受伤。', '不得认定'],
  [23, '养老保险与医疗保险', '在职职工医保', '单位和职工共同缴费。', '城乡居民医保', '个人缴费与政府补助相结合。', '职工基本养老保险 城乡居民基本养老保险'],
  [24, '劳动争议处理程序', '调解', '双方自愿，可不经调解直接申请仲裁。', '仲裁', '劳动争议起诉前一般要先申请仲裁。', '诉讼 一裁终局'],
  [25, '监察、仲裁与行政救济', '劳动保障监察', '向人社部门投诉用人单位的违法行为。', '劳动争议仲裁', '请仲裁委员会裁决劳动争议。', '行政复议 行政诉讼'],
  [26, '内容型激励理论', '保健因素', '改善工作条件能减少不满。', '激励因素', '工作带来的成就感能增加满意。', '双因素理论 需要层次理论 ERG 三重需要理论'],
  [27, '激励过程与实践', '期望', '我努力了，能完成任务吗？', '工具性', '我完成了任务，能得到奖励吗？', '效价 期望理论 公平理论 强化理论 目标管理 参与管理 绩效薪金'],
  [28, '领导理论', '交易型领导', '约定任务和回报，按结果兑现。', '变革型领导', '用共同愿景激发团队改变。', '特质 魅力 路径 目标 权变 LMX 领导成员交换'],
  [29, '决策模型与风格', '经济理性', '掌握全部信息，追求最优方案。', '有限理性', '受信息和认知限制，选满意方案。', '社会模型 指导型 分析型 概念型 行为型'],
  [30, '组织结构与文化', '职能制', '按专业分部门。', '矩阵制', '同时接受职能经理和项目经理的领导。', '行政层级 事业部 矩阵组织'],
  [31, '劳动力供给与失业', '替代效应', '工资率上涨，闲暇更贵，愿多工作。', '收入效应', '工资率上涨，买得起更多闲暇，愿少工作。', '市场分割 摩擦性失业 结构性失业 周期性失业 季节性失业'],
  [32, '一般培训与特殊培训', '一般培训', '换家企业，技能照样用得上。', '特殊培训', '技能主要在本企业派得上用场。'],
  [33, '人力资源预测', '需求预测', '未来业务需要多少人？', '供给预测', '届时能从内部和外部找到多少人？', '德尔菲法 马尔科夫'],
  [34, '甄选与面试', '信度', '重复测量，结果稳定吗？', '效度', '测到了想测的特征吗？', '评价中心'],
  [35, '绩效工具与评价误区', '晕轮效应', '凭一处表现，判断整个人。', '盲点效应', '看不到对方和自己共有的缺点。', '目标管理 KPI BSC 平衡计分卡 标杆 趋中 刻板印象'],
  [36, '职位评价、股权与培训', '学习评估', '培训结束时，会做了吗？', '工作行为评估', '回到岗位后，真的用了吗？', '股票期权 限制性股票 股票增值权 柯氏四层次 反应评估 结果评估']
]
const tables = entries.map(([number, name, left, leftHint, right, rightHint, terms = '']) => ({
  number, name, left, leftHint, right, rightHint,
  keywords: [name, left, right, terms].join('').replace(/\s/g, '').toLowerCase()
}))
const subjects = ['经济基础知识', '人力资源管理']
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ number?: number }>()
const table = computed(() => tables.find(item => item.number === props.number))
const query = ref('')
const keyword = computed(() => query.value.replace(/\s/g, '').toLowerCase())
const groups = computed(() => subjects.map((subject, i) => ({
  subject,
  matches: tables.filter(item => {
    if (i === 0 ? item.number > 18 : item.number <= 18) return false
    if (!keyword.value) return true
    if (/^表?\d+$/.test(keyword.value)) return item.number === Number(keyword.value.replace('表', ''))
    return item.keywords.includes(keyword.value)
  })
})))
const count = computed(() => groups.value.reduce((sum, group) => sum + group.matches.length, 0))
</script>

<template>
  <nav v-if="number === undefined" id="comparison-index" class="compare-index" aria-label="表名索引" tabindex="-1">
    <label for="compare-filter">查找对比表</label>
    <input id="compare-filter" v-model="query" type="search" placeholder="表号或概念，如分层抽样" />
    <div role="status" aria-atomic="true">
      <span v-if="keyword">{{ count ? `找到 ${count} 张表` : '没有匹配的表名。试试更短的关键词，或清空后按科目查找。' }}</span>
    </div>
    <template v-for="group in groups" :key="group.subject + keyword">
      <details v-if="group.matches.length" :open="!!keyword">
        <summary>{{ group.subject }}（{{ group.matches.length }}）</summary>
        <div class="compare-links">
          <a v-for="item in group.matches" :key="item.number" :href="`#compare-${item.number}`">
            <span>{{ item.number }}</span>{{ item.name }}
          </a>
        </div>
      </details>
    </template>
  </nav>
  <div v-else-if="table" class="compare-pair">
    <div><strong>{{ table.left }}</strong>{{ table.leftHint }}</div>
    <div><strong>{{ table.right }}</strong>{{ table.rightHint }}</div>
    <a href="#comparison-index">返回表名索引</a>
  </div>
</template>

<style scoped>
.compare-index {
  padding: var(--ehr-s-4);
  background: var(--ehr-surface);
  border: 1px solid var(--ehr-border);
  border-radius: var(--ehr-r-md);
}
.compare-index label { font-weight: 650; }
.compare-index input {
  width: 100%;
  margin-block: var(--ehr-s-2);
  min-height: 44px;
  padding: var(--ehr-s-2) var(--ehr-s-3);
  border: 1px solid var(--ehr-border-strong);
  border-radius: var(--ehr-r-sm);
  background: var(--ehr-surface);
  color: var(--ehr-ink);
  font-size: var(--ehr-fs-md);
}
.compare-index [role="status"] {
  font-size: var(--ehr-fs-sm);
  color: var(--ehr-ink-2);
}
.compare-index details {
  margin: 0;
  border-top: 1px solid var(--ehr-border);
}
.compare-index summary {
  padding-block: var(--ehr-s-3);
  cursor: pointer;
  font-weight: 600;
}
.compare-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  column-gap: var(--ehr-s-3);
}
.compare-links a {
  display: flex;
  align-items: center;
  min-height: 44px;
  font-size: var(--ehr-fs-sm);
}
.compare-links span {
  flex: none;
  width: 1.75rem;
  color: var(--ehr-ink-3);
  font-variant-numeric: tabular-nums;
}
.compare-index :is(input, summary, a):focus-visible {
  outline: 2px solid var(--ehr-brand);
  outline-offset: 2px;
}
.compare-pair {
  display: none;
  margin-top: var(--ehr-s-3);
  gap: var(--ehr-s-3);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  font-size: var(--ehr-fs-sm);
  line-height: 1.65;
}
.compare-pair div {
  padding-inline-start: var(--ehr-s-2);
  border-inline-start: 2px solid var(--ehr-brand);
}
.compare-pair div + div { border-color: var(--ehr-chart-demand); }
.compare-pair strong {
  display: block;
  color: var(--ehr-ink);
}
.compare-pair a {
  grid-column: 1 / -1;
  justify-self: end;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
:global(.vp-doc p:has(> .ehr-section-anchor[id^="compare-"]:only-child)) { margin: 0; }
:global(.vp-doc .ehr-section-anchor[id^="compare-"]) {
  display: block;
  scroll-margin-top: var(--ehr-sticky-offset);
}
@media screen and (max-width: 959px) {
  .compare-pair { display: grid; }
}
@media print {
  .compare-index { display: none; }
  :global(.compare-sources) { display: none; }
}
</style>
