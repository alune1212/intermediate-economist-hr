import assert from 'node:assert/strict'
import test from 'node:test'
import { createMarkdownRenderer } from 'vitepress'
import { checkQuickChecks } from './validate-quick-checks.mjs'

const markdown = await createMarkdownRenderer(process.cwd(), {}, '/')
const card = (answer, options = "['第一项', '第二项']") =>
  `<QuickCheck :options="${options}" :answer="${answer}" />`

test('课堂快测只统计正文精讲中的实际组件，并核验整章的选项和答案', () => {
  const errors = []
  const source = [
    '## 正文精讲', '', card(1), '', '<!-- ' + card(99) + ' -->', '',
    '~~~vue', card(99), '~~~', '', '行内示例 `' + card(99) + '`', '',
    '## 自测题', '', card(99), '', card(-1), '', card(0.5), '',
    card(0, "['第一项', '']"), '', card(0, 'makeOptions()')
  ].join('\n')
  assert.equal(checkQuickChecks(markdown, source, message => errors.push(message)), 1)
  assert.equal(errors.filter(message => message.includes('整数下标')).length, 3)
  assert.equal(errors.filter(message => message.includes('非空字符串')).length, 2)
})
