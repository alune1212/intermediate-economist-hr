// 学习计划与考试日期配置（首页倒计时、计划看板共用）

/** 目标考试日期：2028 年具体日期尚未公布，暂按 11 月首个周六估算。可在首页覆盖。 */
export const DEFAULT_EXAM_DATE = '2028-11-04'

// 位置对应本地进度与历史备份中的打卡标记。
export const REVIEW_DAYS = [2, 7, 21] as const
export const REVIEW_LABELS: readonly string[] = REVIEW_DAYS.map(day => `D+${day}`)

export interface Phase {
  readonly key: string
  readonly name: string
  readonly start: string // YYYY-MM-DD
  readonly end: string
  readonly goal: string
  readonly tasks: readonly string[]
  readonly milestone: string
}

export const phases: readonly Phase[] = [
  {
    key: 'p1',
    name: '一轮精读（基础期）',
    start: '2026-12-01',
    end: '2027-06-30',
    goal: '按 2026 版教材完成两科 56 章第一轮学习，搭好知识框架。',
    tasks: [
      '人力实务与经济基础交替推进：工作日每天 1–1.5 小时，周末做复盘',
      '每学完 1 章就做本章自测题，错题加入错题本',
      `按 ${REVIEW_LABELS.join(' / ')} 打卡复习`,
      '边学边整理公式、易混对比和法条数字'
    ],
    milestone: '56 章全部标记为“一轮完成”，章节自测正确率 ≥ 70%'
  },
  {
    key: 'p2',
    name: '新教材对照 + 二轮巩固',
    start: '2027-07-01',
    end: '2027-11-15',
    goal: '对照 2027 版大纲和教材更新变动点，完成第二轮复习。',
    tasks: [
      '新大纲（约 6 月下旬）和新教材（约 7 月上旬）发布后，整理变动，更新“教材版本变更记录”',
      '二轮重点：高频章节（★★★★ 以上）、计算题、案例题',
      '可选：报名参加 2027 年考试试水。通过的科目成绩在 2028 年仍有效'
    ],
    milestone: '高频章节正确率 ≥ 80%，错题本清零一轮'
  },
  {
    key: 'p3',
    name: '专题强化 + 历年真题',
    start: '2027-11-16',
    end: '2028-06-30',
    goal: '打通跨章专题，按真题风格训练。',
    tasks: [
      '专题：劳动合同与社保数字、薪酬绩效计算、劳动力市场弹性、统计会计公式',
      '近 5 年真题限时 90 分钟模考，记录到 mock-exams',
      '整理案例题“题干关键词 → 知识点”映射'
    ],
    milestone: '真题模考稳定在 95–110 分'
  },
  {
    key: 'p4',
    name: '2028 新教材差异 + 整卷模考',
    start: '2028-07-01',
    end: '2028-09-30',
    goal: '吃透 2028 版新增和修改考点，提升整卷节奏。',
    tasks: [
      '逐条学习 2028 版变动考点（新增内容是命题热点）',
      '每周 2 套整卷模考，复盘失分模块',
      '报名（约 7–8 月），留意所在省份的通知'
    ],
    milestone: '模考稳定在 100 分以上'
  },
  {
    key: 'p5',
    name: '冲刺速记',
    start: '2028-10-01',
    end: DEFAULT_EXAM_DATE,
    goal: '只看速查页、错题本和新增考点，调整状态。',
    tasks: ['每天 1 套保温模拟', '反复看法条数字速记和公式速查', '考前一周调整作息，熟悉机考操作'],
    milestone: '两科均 ≥ 84 分通过 🎯'
  }
]
