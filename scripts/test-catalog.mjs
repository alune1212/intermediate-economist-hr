import assert from 'node:assert/strict'
import test from 'node:test'
import {
  chapters,
  chapterFile,
  chapterLink,
  orderedParts,
  partAnchorId,
  partLink,
  subjectFile,
  subjectLink
} from '../.vitepress/data/chapters.ts'

test('两科目录及各分组锚点保留公开路径', () => {
  for (const [subject, link, anchors] of [
    ['econ', '/01-economics-basics/', ['part-econ-1', 'part-econ-2', 'part-econ-3', 'part-econ-4', 'part-econ-5', 'part-econ-6']],
    ['hr', '/02-hr-management/', ['part-hr-1', 'part-hr-2', 'part-hr-3']]
  ]) {
    const parts = orderedParts(subject, 'book')
    assert.equal(subjectLink(subject), link)
    assert.equal(subjectFile(subject), `${link.slice(1)}index.md`)
    assert.deepEqual(parts.map(partAnchorId), anchors)
    assert.deepEqual(parts.map(partLink), anchors.map((id) => `${link}#${id}`))
  }
})

test('讲义保留无扩展名的公开路径和对应的 Markdown 文件路径', () => {
  for (const [id, path] of [
    ['econ-02', '01-economics-basics/01-economics/ch02-supply-demand'],
    ['hr-07', '02-hr-management/02-theory/ch07-motivation']
  ]) {
    const chapter = chapters.find((item) => item.id === id)
    assert.ok(chapter)
    assert.equal(chapterLink(chapter), `/${path}`)
    assert.equal(chapterFile(chapter), `${path}.md`)
  }
})
