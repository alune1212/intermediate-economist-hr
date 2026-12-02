// 自测双模式共享状态机回归测试（覆盖单选/多选/案例、空答、少选、重复检查、切换模式交卷、提前离开、单次保存、两轮移出错题）
import test from 'node:test'
import assert from 'node:assert/strict'
import { flatten } from '../.vitepress/theme/quiz-core.ts'
import { mistakeKey } from '../.vitepress/theme/mistake-identity.ts'
import {
  createQuizRound,
  getRoundEarnedScore,
  getRoundTotalScore,
  gradeSingleUnit,
  selectOptionInRound,
  submitPaperRound
} from '../.vitepress/theme/quiz-session.ts'

const SAMPLE_UNITS = [
  {
    key: 'hr-01-s1',
    chapter: 'hr-01',
    kind: 'single',
    stem: '书面劳动合同应当自用工之日起多久内订立？',
    options: ['15日', '1个月', '3个月', '6个月'],
    answer: [1],
    explain: '用工之日起 1 个月内订立书面劳动合同。',
    point: '书面劳动合同订立期限'
  },
  {
    key: 'hr-01-m1',
    chapter: 'hr-01',
    kind: 'multi',
    stem: '关于试用期的说法正确的有？',
    options: ['合同期1年上限2个月', '工资不低于约定工资80%', '同一单位可约定2次', '非全日制不得约定试用期', '不满3个月可约定15天'],
    answer: [0, 1, 3],
    explain: 'A、B、D 正确，同一单位仅可约定一次，不满3个月不得约定。',
    point: '试用期规则'
  },
  {
    key: 'hr-01-c1-1',
    chapter: 'hr-01',
    kind: 'case',
    caseId: 'hr-01-c1',
    material: '某公司与王某签订 3 年期劳动合同，月工资 10000 元，当地社平工资 6000 元。',
    stem: '王某试用期最长不得超过多久，且工资不得低于多少？',
    options: ['6个月', '8000元', '2个月', '7000元'],
    answer: [0, 1],
    explain: '3 年以上上限 6 个月，工资不低于 80% 即 8000 元。',
    point: '试用期综合案例'
  }
]

const [singleKey, multiKey, caseKey] = SAMPLE_UNITS.map(mistakeKey)

test('自测保留题目来源、依据及案例小题的继承和覆盖', () => {
  const question = { stem: '题干', options: ['正确', '错误'], answer: [0], explain: '解析' }
  const units = flatten({
    id: 'hr-01',
    questions: [
      { ...question, id: 'single', type: 'single', origin: 'syllabus-original', basis: '单选依据' },
      {
        id: 'case', type: 'case', material: '案例材料', origin: 'past-exam-adapted', basis: '案例依据',
        items: [
          { ...question, id: 'inherited' },
          { ...question, id: 'overridden', origin: 'syllabus-original', basis: '小题依据' }
        ]
      }
    ]
  })
  assert.deepEqual(units.map(({ origin, basis }) => [origin, basis]), [
    ['syllabus-original', '单选依据'],
    ['past-exam-adapted', '案例依据'],
    ['syllabus-original', '小题依据']
  ])
})

test('三类题型计分、少选0.5分、空答0分与重复检查幂等', () => {
  const store = { mistakes: {}, quiz: {} }
  const round = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')

  // 单选答对 -> 1分
  assert.equal(selectOptionInRound(round, SAMPLE_UNITS[0], 1), true)
  const r1 = gradeSingleUnit(round, 'hr-01-s1', store, '2026-11-30')
  assert.equal(r1.score, 1)
  assert.equal(r1.status, 'correct')
  // 已判题锁定不可改选
  assert.equal(selectOptionInRound(round, SAMPLE_UNITS[0], 0), false)
  assert.deepEqual(round.picked['hr-01-s1'], [1])

  // 多选少选 2 个正确项 -> 1.0分（partial），未满分计入错题
  selectOptionInRound(round, SAMPLE_UNITS[1], 0)
  selectOptionInRound(round, SAMPLE_UNITS[1], 1)
  const r2 = gradeSingleUnit(round, 'hr-01-m1', store, '2026-11-30')
  assert.equal(r2.score, 1)
  assert.equal(r2.status, 'partial')
  assert.equal(store.mistakes[multiKey].wrong, 1)
  assert.equal(store.mistakes[multiKey].streak, 0)

  // 重复检查同一题 -> 不得重复累加 wrong
  const recordedMistake = store.mistakes[multiKey]
  const r2Again = gradeSingleUnit(round, 'hr-01-m1', store, '2026-11-30')
  assert.equal(r2Again, r2)
  assert.equal(store.mistakes[multiKey], recordedMistake)
  assert.equal(store.mistakes[multiKey].wrong, 1)

  // 案例题空答 -> 0分（wrong），计入错题并触发整轮仅保存一次成绩
  const r3 = gradeSingleUnit(round, 'hr-01-c1-1', store, '2026-11-30')
  assert.equal(r3.score, 0)
  assert.equal(r3.status, 'wrong')
  assert.equal(store.mistakes[caseKey].wrong, 1)

  assert.equal(round.roundCompleted, true)
  const saved = store.quiz['hr-01']
  assert.deepEqual(saved, { best: 2, bestTotal: 5, total: 5, last: 2, at: '2026-11-30' })

  // 再次提交整卷也绝不会二次保存或重复记错
  const sub = submitPaperRound(round, store, '2026-12-01')
  assert.equal(sub.newlyGradedCount, 0)
  assert.equal(store.quiz['hr-01'], saved)
  assert.equal(store.mistakes[multiKey].wrong, 1)
  assert.equal(store.mistakes[caseKey].wrong, 1)
})

test('逐题检查部分题后切整卷交卷：仅判剩余题且成绩仅保存一次', () => {
  const store = {
    mistakes: {},
    quiz: { 'hr-01': { best: 4, total: 5, last: 4, at: '2026-11-29' } }
  }
  const round = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')

  // 逐题模式先检查第 1 题（错选）
  selectOptionInRound(round, SAMPLE_UNITS[0], 0)
  gradeSingleUnit(round, 'hr-01-s1', store, '2026-11-30')
  assert.equal(store.mistakes[singleKey].wrong, 1)
  assert.equal(round.roundCompleted, false)
  // 未完成时原有整轮成绩保持不变
  assert.equal(store.quiz['hr-01'].last, 4)

  // 切到整卷模式作答剩余第 2、3 题并交卷
  selectOptionInRound(round, SAMPLE_UNITS[1], 0)
  selectOptionInRound(round, SAMPLE_UNITS[1], 1)
  selectOptionInRound(round, SAMPLE_UNITS[1], 3) // 满分 2
  selectOptionInRound(round, SAMPLE_UNITS[2], 0) // 少选 0.5
  const res = submitPaperRound(round, store, '2026-11-30')

  assert.equal(res.newlyGradedCount, 2)
  assert.equal(res.earned, 2.5)
  assert.equal(res.total, 5)
  // 第 1 题未重复记错
  assert.equal(store.mistakes[singleKey].wrong, 1)
  // 第 2 题满分不记错，第 3 题少选记错 1 次
  assert.equal(store.mistakes[multiKey], undefined)
  assert.equal(store.mistakes[caseKey].wrong, 1)
  // 章节成绩仅写一次，best 保持较高值 4，last 更新为 2.5
  const saved = store.quiz['hr-01']
  assert.deepEqual(saved, { best: 4, bestTotal: 5, total: 5, last: 2.5, at: '2026-11-30' })
  submitPaperRound(round, store, '2026-12-01')
  assert.equal(store.quiz['hr-01'], saved)
})

test('离开未完成的章节自测：保留已检查错题，原章节成绩不变，重进开新一轮', () => {
  const store = {
    mistakes: {},
    quiz: { 'hr-01': { best: 3, total: 5, last: 3, at: '2026-11-28' } }
  }
  const round1 = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')
  // 只检查 1 题就离开
  selectOptionInRound(round1, SAMPLE_UNITS[0], 3) // 错选
  gradeSingleUnit(round1, 'hr-01-s1', store, '2026-11-30')

  assert.equal(store.mistakes[singleKey].wrong, 1)
  assert.equal(store.quiz['hr-01'].last, 3)
  assert.equal(store.quiz['hr-01'].at, '2026-11-28')

  // 重新进入开启新一轮（干净状态，未继承旧轮 picked/graded）
  const round2 = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')
  assert.equal(Object.keys(round2.graded).length, 0)
  assert.equal(getRoundEarnedScore(round2), 0)
  assert.equal(getRoundTotalScore(round2), 5)
})

test('新旧试卷满分不同，按得分率选择最佳成绩并保留原分母', () => {
  const store = { mistakes: {}, quiz: { 'hr-01': { best: 3, total: 3, last: 3, at: '2026-11-29' } } }
  const nextRound = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')
  for (const unit of SAMPLE_UNITS.slice(1)) {
    for (const option of unit.answer) selectOptionInRound(nextRound, unit, option)
  }
  submitPaperRound(nextRound, store, '2026-11-30')
  assert.deepEqual(store.quiz['hr-01'], { best: 3, bestTotal: 3, total: 5, last: 4, at: '2026-11-30' })

  const perfectRound = createQuizRound(SAMPLE_UNITS, 'chapter', 'hr-01')
  for (const unit of SAMPLE_UNITS) {
    for (const option of unit.answer) selectOptionInRound(perfectRound, unit, option)
  }
  submitPaperRound(perfectRound, store, '2026-12-01')
  assert.deepEqual(store.quiz['hr-01'], { best: 5, bestTotal: 5, total: 5, last: 5, at: '2026-12-01' })
})

test('整卷提交按线性次数访问题单，只结算一次', () => {
  const units = Array.from({ length: 200 }, (_, i) => ({ ...SAMPLE_UNITS[0], key: `q-${i}` }))
  const round = createQuizRound(units, 'chapter', 'hr-01')
  let reads = 0
  let writes = 0
  round.units = new Proxy(round.units, {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++
      return Reflect.get(target, key, receiver)
    }
  })
  const quiz = new Proxy({}, {
    set(target, key, record) {
      writes++
      return Reflect.set(target, key, record)
    }
  })
  const store = { mistakes: {}, quiz }
  const result = submitPaperRound(round, store, '2026-12-01')
  assert.equal(result.newlyGradedCount, units.length)
  assert.equal(writes, 1)
  assert.ok(reads <= 8 * units.length, `题单读取 ${reads} 次`)
  submitPaperRound(round, store, '2026-12-02')
  assert.equal(writes, 1)
})

test('结算写入失败后允许重试，保留已判结果且不重复记录错题', () => {
  const round = createQuizRound([SAMPLE_UNITS[0]], 'chapter', 'hr-01')
  const store = { mistakes: {}, quiz: Object.freeze({}) }
  assert.throws(() => submitPaperRound(round, store, '2026-11-30'), TypeError)
  const savedMistake = store.mistakes[singleKey]
  assert.equal(savedMistake.wrong, 1)
  assert.equal(round.roundCompleted, false)

  store.quiz = {}
  assert.deepEqual(submitPaperRound(round, store, '2026-11-30'), { newlyGradedCount: 0, earned: 0, total: 1 })
  assert.equal(round.roundCompleted, true)
  assert.equal(store.mistakes[singleKey], savedMistake)
  assert.equal(store.quiz['hr-01'].last, 0)
})

test('错题重做连续两轮满分后移出错题本，且本轮快照内解析仍完整保留', () => {
  const store = {
    mistakes: {
      [singleKey]: { chapter: 'hr-01', addedAt: '2026-11-28', wrong: 2, streak: 0 }
    },
    quiz: {}
  }

  // 第 1 轮错题重做答对 -> streak 变 1，尚未移出
  const r1 = createQuizRound([SAMPLE_UNITS[0]], 'mistakes')
  selectOptionInRound(r1, SAMPLE_UNITS[0], 1)
  const g1 = gradeSingleUnit(r1, 'hr-01-s1', store, '2026-11-29')
  assert.equal(g1.removedFromMistakes, false)
  assert.equal(store.mistakes[singleKey].streak, 1)

  // 第 2 轮错题重做再次答对 -> streak 达 2，从错题本移出，且本轮题目与判分结果保留
  const r2 = createQuizRound([SAMPLE_UNITS[0]], 'mistakes')
  selectOptionInRound(r2, SAMPLE_UNITS[0], 1)
  const g2 = gradeSingleUnit(r2, 'hr-01-s1', store, '2026-11-30')
  assert.equal(g2.removedFromMistakes, true)
  assert.equal(store.mistakes[singleKey], undefined)
  assert.equal(r2.units.length, 1)
  assert.equal(r2.units[0].explain, SAMPLE_UNITS[0].explain)
  assert.equal(r2.graded['hr-01-s1'].status, 'correct')
  // 错题重做不会写入 state.quiz
  assert.deepEqual(store.quiz, {})
})

test('已入册错题在章节自测中答满分累计连对但不直接移出，答错清零连对', () => {
  const store = {
    mistakes: {
      [singleKey]: { chapter: 'hr-01', addedAt: '2026-11-28', wrong: 1, streak: 1 }
    },
    quiz: {}
  }
  const round = createQuizRound([SAMPLE_UNITS[0]], 'chapter', 'hr-01')
  selectOptionInRound(round, SAMPLE_UNITS[0], 1)
  const g = gradeSingleUnit(round, 'hr-01-s1', store, '2026-11-30')
  assert.equal(g.removedFromMistakes, false)
  assert.equal(store.mistakes[singleKey].streak, 2)

  // 后续若在错题重做中答错，清零 streak 并累加 wrong
  const wrongRound = createQuizRound([SAMPLE_UNITS[0]], 'mistakes')
  selectOptionInRound(wrongRound, SAMPLE_UNITS[0], 0)
  gradeSingleUnit(wrongRound, 'hr-01-s1', store, '2026-11-30')
  assert.equal(store.mistakes[singleKey].streak, 0)
  assert.equal(store.mistakes[singleKey].wrong, 2)
})
