import assert from 'node:assert/strict'
import test from 'node:test'
import MiniSearch from 'minisearch'
import { resolveUserConfig } from 'vitepress'
import { isActive } from 'vitepress/dist/client/shared.js'
import { parseCatalogFilter } from '../.vitepress/theme/catalog.ts'
import { pushCatalogFilter, routeSearch, syncRouteSearch } from '../.vitepress/theme/navigation.ts'
import { daysToExam, startStudyClock, studyDate } from '../.vitepress/theme/study-clock.ts'
import { today } from '../.vitepress/theme/calendar.ts'
import { setExamDate } from '../.vitepress/theme/store.ts'

test('中文多词查询保留空格和标点边界，导航仅匹配所指页面', async () => {
  const [config] = await resolveUserConfig(process.cwd(), 'build', 'production')
  const { options, searchOptions } = config.themeConfig.search.options.miniSearch
  const index = new MiniSearch({ fields: ['text'], ...options, searchOptions })
  index.add({ id: 1, text: '劳动合同争议可以申请仲裁，GDP 增长 2.5%' })
  for (const query of ['劳动合同 仲裁', '劳动合同，仲裁', 'gdp 2.5%']) {
    assert.deepEqual(index.search(query).map(result => result.id), [1])
  }
  const active = (label, path) => {
    const item = config.themeConfig.nav.find(item => item.text === label)
    return isActive(path, '', item.activeMatch ?? item.link, Boolean(item.activeMatch))
  }
  assert.equal(active('错题本', '03-practice/mistakes/index.md'), true)
  assert.equal(active('错题本', '03-practice/mock-exams/index.md'), false)
  assert.equal(active('学习计划', 'docs/study-plan.md'), true)
  assert.equal(active('学习计划', 'docs/exam-guide.md'), false)
})

test('切换目录筛选时，前后两条历史记录均保留当前位置', (t) => {
  const location = new URL('https://example.test/hr/?page=1&filter=changed#part-hr-1')
  const entries = [{ state: { extra: 1 }, url: location.href }]
  const history = {
    get state() { return entries.at(-1).state },
    replaceState(state) { entries.at(-1).state = state },
    pushState(state, _, url) {
      location.href = new URL(url, location).href
      entries.push({ state, url: location.href })
    }
  }
  globalThis.window = { location, history, scrollY: 565 }
  t.after(() => { delete globalThis.window })
  pushCatalogFilter('star5')
  assert.deepEqual(entries.map(entry => entry.state), [{ extra: 1, scrollPosition: 565 }, { scrollPosition: 565 }])
  assert.equal(routeSearch.value, '?page=1&filter=star5')
  assert.equal(location.hash, '#part-hr-1')
  pushCatalogFilter('star5')
  assert.equal(entries.length, 2)

  for (const [entry, expected] of [[entries[0], 'changed'], [entries[1], 'star5']]) {
    location.href = entry.url
    syncRouteSearch()
    assert.equal(parseCatalogFilter(routeSearch.value), expected)
  }

  pushCatalogFilter('all')
  assert.equal(routeSearch.value, '?page=1')
  assert.equal(location.hash, '#part-hr-1')
})

test('考试时间到达和标签重新激活均会刷新共享时钟，卸载后停止', (t) => {
  const before = new Date(2028, 10, 3, 23, 59, 59)
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: before })
  globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout })
  globalThis.document = new EventTarget()
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    setExamDate()
  })
  setExamDate('2028-11-04')
  const stop = startStudyClock()
  assert.equal(daysToExam.value, 1)
  t.mock.timers.tick(1000)
  assert.equal(daysToExam.value, 0)
  setExamDate('2028-11-05')
  assert.equal(daysToExam.value, 1)
  const later = new Date(2028, 10, 5, 10)
  t.mock.timers.setTime(later.getTime())
  window.dispatchEvent(new Event('focus'))
  assert.equal(daysToExam.value, 0)
  assert.equal(studyDate.value, today(later))
  stop()
  document.dispatchEvent(new Event('visibilitychange'))
  t.mock.timers.tick(86_400_000)
  assert.equal(daysToExam.value, null)
})
