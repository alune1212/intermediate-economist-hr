import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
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
import { buildCatalogHref, catalogFilters, parseCatalogFilter } from '../.vitepress/theme/catalog.ts'
import { loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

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

test('分享目录仅使用既有筛选参数，缺省和未知值回到全部', () => {
  const path = '/02-hr-management/'
  assert.equal(buildCatalogHref('hr', 'all'), path)
  for (const filter of ['star5', 'changed', 'todo']) {
    assert.equal(buildCatalogHref('hr', filter), `${path}?filter=${filter}`)
    assert.equal(parseCatalogFilter(`?page=1&filter=${filter}`), filter)
  }
  for (const search of ['', '?filter=all', '?filter=constructor', '?filter=invalid', '?filter=']) {
    assert.equal(parseCatalogFilter(search), 'all')
  }
  assert.equal(parseCatalogFilter('?filter=changed&filter=todo'), 'changed')
})

test('五星和教材重点变动筛选遵循章节清单，未完成包含未开始和学习中', () => {
  const chapter = (id) => chapters.find((item) => item.id === id)
  assert.equal(catalogFilters.star5.matches(chapter('econ-02')), true)
  assert.equal(catalogFilters.star5.matches(chapter('econ-03')), false)
  for (const id of ['hr-01', 'econ-01']) assert.equal(catalogFilters.changed.matches(chapter(id)), true)
  for (const id of ['hr-02', 'econ-04']) assert.equal(catalogFilters.changed.matches(chapter(id)), false)
  for (const [status, unfinished] of [['todo', true], ['learning', true], ['done', false], ['solid', false]]) {
    assert.equal(catalogFilters.todo.matches(chapter('hr-01'), status), unfinished)
  }
})

test('目录从 URL 水合筛选，分组、计数和跨科链接随当前筛选保持一致', async (t) => {
  setupDomGlobals()
  window.location = new URL('https://example.test/intermediate-economist-hr/02-hr-management/?filter=todo')
  const theme = fileURLToPath(new URL('../.vitepress/theme/', import.meta.url))
  const { setStatus } = loadVueModule(`${theme}store.ts`)
  const ChapterList = loadVueModule(`${theme}components/ChapterList.vue`).default
  const mounted = mountTestComponent(ChapterList, { subject: 'hr' })
  t.after(mounted.unmount)
  setStatus('hr-01', 'done')
  setStatus('hr-02', 'solid')
  setStatus('hr-03', 'learning')
  await mounted.nextTick()

  const groups = () => mounted.root.findAll((node) => node.tag === 'section').map((node) => node.props.id)
  const visibleCards = () => mounted.root.findAll((node) => node.tag === 'article').length
  const activeFilter = mounted.root.find((node) => node.tag === 'button' && node.props['aria-pressed'] === 'true' &&
    node.textContent().includes('未完成'))
  assert.equal(activeFilter.find((node) => node.props.class === 'ehr-filter-num').textContent(), '17')
  assert.equal(visibleCards(), 17)
  assert.match(mounted.root.textContent(), /共 19 章，已完成 2 章/)
  const masteryBar = mounted.root.find((node) => node.props.class === 'ehr-mastery-bar')
  assert.equal(masteryBar.props.role, 'img')
  assert.match(masteryBar.props['aria-label'], /已巩固 1 章、一轮完成 1 章、学习中 1 章、未开始 16 章/)
  const continueLink = mounted.root.find((node) => (node.props.class ?? '').includes('ehr-continue-action'))
  assert.match(continueLink.textContent(), /继续学习 · 第 3 章/)
  assert.ok(continueLink.props.href.endsWith('#first-question'))
  assert.ok(mounted.root.find((node) => node.props.href === '/intermediate-economist-hr/01-economics-basics/?filter=todo'))
  assert.deepEqual(groups(), ['part-hr-2', 'part-hr-3', 'part-hr-1'])

  mounted.root.find((node) => node.tag === 'button' && node.textContent().includes('教材章序')).click()
  await mounted.nextTick()
  assert.deepEqual(groups(), ['part-hr-1', 'part-hr-2', 'part-hr-3'])
  assert.equal(visibleCards(), 17)
})
