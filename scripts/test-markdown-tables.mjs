import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer, resolveConfig } from 'vitepress'
import { observeScrollableTables } from '../.vitepress/theme/scrollable-tables.ts'
import {
  analyzeRawFlashcardTokens,
  auditFlashcardHtml,
  extractExecutableHashMaps,
  inspectHtmlBootstrapAndPreloads,
  isValidVitePressAppEntry
} from './build-audit-utils.mjs'
import { TestNode } from './vue-harness.mjs'

test('滚动区观察包裹层和内表，任一轴溢出才进入 Tab 顺序', (t) => {
  const table = new TestNode('table')
  const region = Object.assign(new TestNode('div'), {
    firstElementChild: table,
    clientWidth: 200,
    scrollWidth: 300,
    clientHeight: 100,
    scrollHeight: 101
  })
  const observed = []
  let onResize
  let disconnected = false
  globalThis.ResizeObserver = class {
    constructor(callback) { onResize = callback }
    observe(target) { observed.push(target) }
    disconnect() { disconnected = true }
  }
  t.after(() => { delete globalThis.ResizeObserver })

  const { disconnect } = observeScrollableTables([region])
  assert.deepEqual(observed, [region, table])
  assert.equal(region.getAttribute('tabindex'), '0')
  region.scrollWidth = 201
  onResize([{ target: table }])
  assert.equal(region.getAttribute('tabindex'), null)
  region.scrollHeight = 102
  onResize([{ target: region }])
  assert.equal(region.getAttribute('tabindex'), '0')
  disconnect()
  assert.equal(disconnected, true)
})

test('具名滚动区内的 Markdown 表格保留属性与表头语义，内表不再占默认 Tab 停靠点', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { srcDir, markdown, site } = await resolveConfig(root)
  const renderer = await createMarkdownRenderer(srcDir, markdown, site.base)
  const html = renderer.render([
    '## 表格示例', '',
    '| 项目 | 说明 |', '| --- | --- |', '| 甲 | 示例 |', '',
    '{#example .sample-table}', '',
    '| 项目 | 说明 |', '| --- | --- |', '| 乙 | 示例 |'
  ].join('\n'))

  const tableTags = html.match(/<table\b[^>]*>/g)
  assert.equal(tableTags?.length, 2)
  assert.ok(tableTags.every((tag) => !tag.includes('tabindex')))
  assert.match(tableTags[0], /id="example"/)
  assert.match(tableTags[0], /class="sample-table"/)
  assert.match(html, /class="ehr-table-wrap" role="region" aria-label="表格示例数据表"/)
  assert.match(html, /<caption class="ehr-sr-only">表格示例数据表<\/caption>/)
  assert.match(html, /<th scope="col">项目<\/th>/)
})

test('ehr_flashcard_checklist 严格作用于顶层 ## 速记卡 直属无序列表首段，排除引用块、嵌套子表/子列表、次段与转义方括号', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { srcDir, markdown, site } = await resolveConfig(root)
  const renderer = await createMarkdownRenderer(srcDir, markdown, site.base)
  const html = renderer.render([
    '## 正文精讲', '',
    '- [ ] 正文中的方括号列表不应被转为速记卡复选框', '',
    '> ## 速记卡 {#速记卡}', '>', '> - [ ] 引用块内的显式 ID 伪标题也不应抢占或开启速记卡转换', '',
    '- [ ] 引用块之后的普通章节列表仍不应被转换', '',
    '| 指标 | 数值 |', '| --- | --- |', '| 试用期 | 6个月 |', '',
    '{#core-table .custom-table}', '',
    '## 速记卡', '',
    '- [ ] **口头变更**：实际履行超过 `1个月` 且内容合法有效。',
    '  1. [ ] 嵌套有序子项不应被转换',
    '- [x] `Ed > 1` 富有弹性，降价促增收。', '',
    '  [ ] 同一列表项的第二段落不应被转换',
    '- \\[ ] 反斜杠转义方括号不应被转换', '',
    '| [ ] 表头方括号 | 说明 |', '| --- | --- |', '| [ ] 单元格方括号 | 示例 |', '',
    '## 自测题', '',
    '- [ ] 离开速记卡后的下一节列表也不应被转换'
  ].join('\n'))

  // 仅速记卡内 2 条顶层未转义首段无序项被转换为原生复选框
  const checks = html.match(/<input type="checkbox" class="ehr-flashcard-check"[^>]*>/g) ?? []
  assert.equal(checks.length, 2)
  assert.ok(!checks[0].includes('checked'))
  assert.ok(checks[1].includes('checked'))

  // 首词加粗与行内代码均原样保留，且字面量 [ ] 已剥离
  assert.match(
    html,
    /<span class="ehr-flashcard-text"><strong>口头变更<\/strong>：实际履行超过 <code>1个月<\/code> 且内容合法有效。<\/span>/
  )
  assert.match(
    html,
    /<span class="ehr-flashcard-text"><code>Ed &gt; 1<\/code> 富有弹性，降价促增收。<\/span>/
  )

  // 引用块内的伪标题不得抢占 #速记卡 锚点，真正的顶层小节必须稳定获得 id="速记卡"
  assert.match(html, /<blockquote>\s*<h2>速记卡<\/h2>/)
  assert.match(html, /<h2 id="速记卡" tabindex="-1">速记卡/)
  assert.doesNotMatch(html, /id="速记卡-1"/)

  // 五类反例均未被误转为复选框
  assert.match(html, /<li>\[ \] 引用块之后的普通章节列表仍不应被转换<\/li>/)
  assert.match(html, /<li>\[ \] 嵌套有序子项不应被转换<\/li>/)
  assert.match(html, /<p>\[ \] 同一列表项的第二段落不应被转换<\/p>/)
  assert.match(html, /<li>\s*<p>\[ \] 反斜杠转义方括号不应被转换<\/p>\s*<\/li>/)
  assert.match(html, /<th scope="col">\[ \] 表头方括号<\/th>/)
  assert.match(html, /<li>\[ \] 离开速记卡后的下一节列表也不应被转换<\/li>/)

  // 同文档内的表格包装与自定义属性完好无损
  assert.match(html, /class="ehr-table-wrap" role="region" aria-label="正文精讲数据表"/)
  assert.match(html, /<table id="core-table" class="custom-table">/)
})

test('嵌套标题与列表项锚点治理：保留无冲突显式 {#reference-1} 与手写链接，围栏代码后第二段不误转换，独立统计兼容重复显式锚点', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { srcDir, markdown, site } = await resolveConfig(root)
  const renderer = await createMarkdownRenderer(srcDir, markdown, site.base)
  const rawMd = await createMarkdownRenderer(srcDir, { lineNumbers: false }, site.base)

  const mdSource = [
    '> ### 引用说明甲 {#reference}', '',
    '> ### 引用说明乙 [回看甲](#reference) {#reference}', '',
    '> ### 引用说明丙 {#reference-1}', '',
    '- 普通条目 {#item-note}',
    '- 冲突列表项 {#速记卡}',
    '- ## 列表内伪标题', '',
    '## 速记卡', '',
    '- [ ] 顶层速记条目一',
    '  - [ ] 合法嵌套无序子列表不应误报或转换',
    '- ```txt',
    '  前置代码块',
    '  ```', '',
    '  [ ] 围栏代码块之后的第二段不应被转换', '',
    '::: tip',
    '## 容器内小节标题不应截断速记卡',
    ':::', '',
    '- [ ] 顶层速记条目二', '',
    '> ## 旁注 {#速记卡}'
  ].join('\n')

  const html = renderer.render(mdSource)

  // 两个嵌套 {#reference} 中第 2 个自动避开后续显式 {#reference-1}，且不改写标题内作者手写的 #reference 链接
  assert.match(html, /<h3 id="reference" tabindex="-1">引用说明甲 <a class="header-anchor" href="#reference"/)
  assert.match(
    html,
    /<h3 id="reference-2" tabindex="-1">引用说明乙 <a href="#reference"[^>]*>回看甲<\/a> {#reference} <a class="header-anchor" href="#reference-2"|<h3 id="reference-2" tabindex="-1">引用说明乙 <a href="#reference"[^>]*>回看甲<\/a>\s*<a class="header-anchor" href="#reference-2"/
  )
  assert.match(html, /<h3 id="reference-1" tabindex="-1">引用说明丙 <a class="header-anchor" href="#reference-1"/)
  assert.match(html, /<li id="item-note">普通条目<\/li>/)

  // 落到 <li> 与文末引用标题上的冲突 {#速记卡} 均被剥离，全页仅顶层 <h2> 拥有唯一 id="速记卡"
  assert.equal((html.match(/\bid="速记卡"(?=[\s>"'])/g) ?? []).length, 1)
  assert.match(html, /<h2 id="速记卡" tabindex="-1">速记卡/)

  // 围栏代码后的 `[ ] 第二段` 不应被转换为复选框，仅两条真正顶层首段项转换，且独立统计不因重复显式 ID 抛错
  const rawStats = analyzeRawFlashcardTokens(rawMd, mdSource)
  assert.equal(rawStats.expectedConverted, 2)

  // 产物审计器在 ::: tip 容器内存在 <h2> 时不提前截断，计满 2 个复选框且对嵌套子列表零误报
  const audit = auditFlashcardHtml(`<main><div class="vp-doc"><div>${html}</div></div></main>`)
  assert.equal(audit.activeFlashcardIdCount, 1)
  assert.equal(audit.sectionCheckCount, 2)
  assert.equal(audit.unconvertedTopLiPrefixCount, 0)
  assert.equal(audit.wrappedResidualPrefixCount, 0)
})

test('构建静态审计工具：识别自定义容器内伪标题不截断、捕获裸 [ ] 与 label 前残留、拒绝重复入口与注释脚本伪装', () => {
  // 1. 列表与 ::: tip 容器内嵌套 <h2> 不截断 #速记卡；裸 `[ ]`、`<label>` 紧前 `[ ] ` 及包装内 `[ ] 正文` 均被检出
  const trickySectionHtml = [
    '<main><div class="vp-doc"><div>',
    '<h2 id="速记卡" tabindex="-1">速记卡</h2>',
    '<ul><li>前置说明<h2>列表内伪标题不应截断</h2></li></ul>',
    '<div class="tip custom-block"><h2>容器内伪标题不应截断</h2></div>',
    '<ul class="ehr-flashcard-list">',
    '  <li class="ehr-flashcard-li"><label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check"><span class="ehr-flashcard-text">正常条目</span></label><ul><li>[ ] 合法嵌套子项</li></ul></li>',
    '  <li class="ehr-flashcard-li"><label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check"><span class="ehr-flashcard-text">[ ] 包装内复现的残留前缀</span></label></li>',
    '  <li class="ehr-flashcard-li"><label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check"><span class="ehr-flashcard-text">[ ]</span></label></li>',
    '  <li class="ehr-flashcard-li">[ ] <label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check"><span class="ehr-flashcard-text">标签前残留</span></label></li>',
    '</ul>',
    '<h2 id="自测题">自测题</h2>',
    '</div></div></main>'
  ].join('\n')

  const fcAudit = auditFlashcardHtml(trickySectionHtml)
  assert.equal(fcAudit.sectionCheckCount, 4, '列表或 ::: tip 容器内 <h2> 之后的速记卡条目不得被截断漏算')
  assert.equal(fcAudit.unconvertedTopLiPrefixCount, 0, '合法嵌套无序子列表不应误报')
  assert.equal(fcAudit.wrappedResidualPrefixCount, 3, '包装内前缀、纯裸 [ ] 与 label 紧前 [ ] 均须检出')

  // 2. HTML 注释、框架 chunk 替换、重复主入口标签、JSON 类型脚本及 JS 注释内的 __VP_HASH_MAP__ 均必须被拒绝
  const validInlineMap = '<script>window.__VP_HASH_MAP__=JSON.parse("{\\"index.md\\":\\"AbCd1234\\"}");</script>'
  const commentedOutHtml = [
    '<!-- <script type="module" src="/intermediate-economist-hr/assets/app.real.js"></script>',
    '<link rel="modulepreload" href="/intermediate-economist-hr/assets/index.md.AbCd1234.lean.js"> -->',
    '<script type="module" src="/intermediate-economist-hr/assets/chunks/framework.fake.js"></script>',
    validInlineMap
  ].join('\n')

  const badInspect = inspectHtmlBootstrapAndPreloads(commentedOutHtml, {
    base: '/intermediate-economist-hr/',
    expectedAppEntryFile: 'app.real.js',
    expectedLeanFile: 'index.md.AbCd1234.lean.js',
    expectedMdKey: 'index.md',
    expectedHash: 'AbCd1234'
  })
  assert.equal(badInspect.hasValidAppBootstrap, false)
  assert.equal(badInspect.hasExpectedPagePreload, false)
  assert.equal(badInspect.hasMatchingHash, true)

  const duplicateEntryAndCommentedMapHtml = [
    '<script type="module" src="/intermediate-economist-hr/assets/app.real.js"></script>',
    '<script type="module" src="/intermediate-economist-hr/assets/app.real.js"></script>',
    '<link rel="modulepreload" href="/intermediate-economist-hr/assets/index.md.AbCd1234.lean.js">',
    '<script type="application/json">window.__VP_HASH_MAP__=JSON.parse("{\\"index.md\\":\\"AbCd1234\\"}");</script>',
    '<script>/* window.__VP_HASH_MAP__=JSON.parse("{\\"index.md\\":\\"AbCd1234\\"}"); */</script>'
  ].join('\n')

  const dupInspect = inspectHtmlBootstrapAndPreloads(duplicateEntryAndCommentedMapHtml, {
    base: '/intermediate-economist-hr/',
    expectedAppEntryFile: 'app.real.js',
    expectedLeanFile: 'index.md.AbCd1234.lean.js',
    expectedMdKey: 'index.md',
    expectedHash: 'AbCd1234'
  })
  assert.equal(dupInspect.hasValidAppBootstrap, false, '重复主入口标签必须拒绝')
  assert.equal(dupInspect.hasExpectedPagePreload, true)
  assert.equal(dupInspect.hasMatchingHash, false, '非可执行脚本或 JS 注释内的 __VP_HASH_MAP__ 必须拒绝')

  assert.equal(isValidVitePressAppEntry('export const dummy = 1'), false)
  assert.equal(
    isValidVitePressAppEntry('/* const S={name:"VitePressApp"};t.replace(/\\.js$/,".lean.js");import(t);e.mount("#app") */'),
    false,
    '仅存在于注释中的关键字不得通过主入口 AST 校验'
  )
  assert.equal(
    isValidVitePressAppEntry(
      'const S={name:"VitePressApp"};const load=(t)=>import(t.replace(/\\.js$/,".lean.js"));e.mount("#app")'
    ),
    true
  )
})

test('VitePress 2 元数据模块须先于唯一主入口执行，路由哈希须来自该模块', () => {
  const base = '/fixture/'
  const asset = `${base}assets/`
  const script = (file) => `<script type="module" src="${asset}${file}"></script>`
  const file = 'chunks/metadata.1234abcd.js'
  const code = 'window.__VP_HASH_MAP__=JSON.parse(\'{"index.md":"abcdefgh"}\')'
  const options = {
    base,
    expectedAppEntryFile: 'app.main.js',
    expectedMdKey: 'index.md',
    expectedHash: 'abcdefgh',
    metadata: { file, maps: extractExecutableHashMaps(code) }
  }
  const html = script(file) + script(options.expectedAppEntryFile)
  const inspect = (html, overrides = {}) => inspectHtmlBootstrapAndPreloads(html, { ...options, ...overrides })
  assert.equal(inspect(html).hasValidAppBootstrap, true)
  assert.equal(inspect(html, { base: '/' }).hasValidAppBootstrap, false)
  assert.equal(inspect(html).hasMatchingHash, true)
  assert.equal(inspect(script(options.expectedAppEntryFile) + script(file)).hasValidAppBootstrap, false)
  assert.equal(inspect(html + script(file)).hasValidAppBootstrap, false)
  assert.equal(inspect(html, { expectedHash: '过期哈希' }).hasMatchingHash, false)
  assert.equal(inspect(html + `<script>${code}</script>`).hasMatchingHash, false)
  assert.equal(isValidVitePressAppEntry('const s={name:`VitePressApp`};import(t.replace(/x/,`.lean.js`));e.mount(`#app`)'), true)
})
