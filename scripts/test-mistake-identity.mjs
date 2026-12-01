import assert from 'node:assert/strict'
import test from 'node:test'
import { flatten } from '../.vitepress/theme/quiz-core.ts'
import { migrateMistakes, mistakeKey } from '../.vitepress/theme/mistake-identity.ts'

const record = (chapter, addedAt = '2026-11-30') => ({ chapter, addedAt, wrong: 1, streak: 0 })

test('各批次题库按改版前可证实的时间匹配原题，保留记录内容', () => {
  const pilot = record('econ-02')
  const later = record('econ-19')
  const old = { 'econ-02-q08': pilot, 'econ-19-q10': later }
  const before = migrateMistakes(old, '2026-11-29T20:00:00.000Z')
  assert.deepEqual({ ...before }, { 'm2:econ-02-q09': pilot, 'm2:econ-19-q12': later })
  const between = migrateMistakes(old, '2026-11-30T02:30:00.000Z')
  assert.deepEqual({ ...between }, { 'econ-02-q08': pilot, 'm2:econ-19-q12': later })
  const current = migrateMistakes(old, '2026-12-01T12:00:00.000Z')
  assert.deepEqual({ ...current }, old)
})

test('日期不确定、旧题已替换或迁移将发生碰撞时，保留原记录', () => {
  const early = record('hr-01', '2026-11-28')
  const raw = {
    'hr-01-q06': early,
    'hr-01-q07': { ...early, wrong: 2 },
    'hr-01-q08': record('hr-01', '2026-11-29'),
    'econ-02-q05': record('econ-02', '2026-11-28'),
    'hr-01-q09': early,
    'm2:hr-01-q10': record('hr-01'),
    'hr-01-q14': early,
    'hr-01-c01-1': early
  }
  const expected = { ...raw }
  delete expected['hr-01-q06']
  delete expected['hr-01-c01-1']
  expected['m2:hr-01-q07'] = early
  expected['m2:hr-01-c01-1'] = early
  const result = migrateMistakes(raw)
  assert.deepEqual({ ...result }, expected)
  assert.deepEqual(migrateMistakes(result), result)
})

test('正式题号在数组改序和题文勘误后仍能匹配原存档，新题另有标识', () => {
  const first = { id: 'econ-30-q03', type: 'single', stem: '应收账款怎么填列？', options: ['240', '330'], answer: [1], explain: '旧解析' }
  const other = { ...first, id: 'econ-30-q14' }
  const current = flatten({ id: 'econ-30', questions: [other, { ...first, stem: '应收账款如何填列？', answer: [0] }] })
  const rec = record('econ-30')
  const restored = migrateMistakes({ 'econ-30-q03': rec })
  assert.equal(restored[mistakeKey(current[0])], undefined)
  assert.equal(restored[mistakeKey(current[1])], rec)
})
