// 构建产物验证：核心页面、独立转换前令牌级速记卡计数与层级残留检查、真实启动入口 + hashmap 归属与双向 AST 分包隔离
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { createMarkdownRenderer, resolveConfig } from 'vitepress'
import { flatten } from '../.vitepress/theme/quiz-core.ts'
import { chapters, chapterFile, orderedParts, partAnchorId, subjectFile, subjects } from '../.vitepress/data/chapters.ts'
import {
  analyzeRawFlashcardTokens,
  auditFlashcardHtml,
  extractExecutableHashMaps,
  extractStaticRelativeImports,
  hasAstIdentifier,
  inspectHtmlBootstrapAndPreloads,
  isValidVitePressAppEntry,
  tokenizeActiveHtml
} from './build-audit-utils.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, '.vitepress', 'dist')
const errors = []

const ensureNonEmpty = (relPath) => {
  const full = join(dist, relPath)
  if (!existsSync(full)) return errors.push(`缺少构建产物：${relPath}`)
  if (statSync(full).size === 0) errors.push(`构建产物为空文件：${relPath}`)
}

if (!existsSync(dist)) {
  console.error('✘ 未找到 .vitepress/dist，请先执行 npm run build')
  process.exit(1)
}

const minSample = extractStaticRelativeImports(
  'import{a}from"./a.js";import"./b.js";export{c}from"./c.js";const d=()=>import("./lazy.js");'
)
if (minSample.join(',') !== './a.js,./b.js,./c.js') {
  errors.push(`AST 静态导入提取器自检异常：${minSample.join(',')}`)
}

// 独立的纯净 Markdown 渲染器（不挂载项目自定义规则，并关闭默认 anchor 防止重复显式 ID 干扰令牌统计）
const { site: { base } } = await resolveConfig(root, 'build', 'production')
const rawMdRenderer = await createMarkdownRenderer(root, { lineNumbers: false }, base)
rawMdRenderer.core.ruler.disable('anchor', true)

// 读取 VitePress 构建生成的 hashmap.json 与唯一启动入口 app.<hash>.js
const hashmapPath = join(dist, 'hashmap.json')
const hashmap = existsSync(hashmapPath) ? JSON.parse(readFileSync(hashmapPath, 'utf8')) : {}
if (Object.keys(hashmap).length === 0) {
  errors.push('缺少或为空的 .vitepress/dist/hashmap.json')
}

const assetsDir = join(dist, 'assets')
const assets = existsSync(assetsDir) ? readdirSync(assetsDir) : []
const chunksDir = join(assetsDir, 'chunks')
const metadataFiles = existsSync(chunksDir)
  ? readdirSync(chunksDir).filter((file) => /^metadata\.[\da-f]+\.js$/.test(file))
  : []
if (metadataFiles.length !== 1) errors.push(`路由元数据文件数量异常：实际 ${metadataFiles.length} 个（应为 1 个）`)
const metadata = metadataFiles.length === 1 ? {
  file: `chunks/${metadataFiles[0]}`,
  maps: extractExecutableHashMaps(readFileSync(join(chunksDir, metadataFiles[0]), 'utf8'))
} : null
const appEntryFiles = assets.filter((f) => /^app\.[^.]+\.js$/.test(f))
let expectedAppEntryFile = ''
if (appEntryFiles.length !== 1) {
  errors.push(`构建产物中的主启动入口 app.*.js 数量异常：实际 ${appEntryFiles.length} 个（应为 1 个）`)
} else {
  expectedAppEntryFile = appEntryFiles[0]
  const appAbs = resolve(assetsDir, expectedAppEntryFile)
  const appCode = readFileSync(appAbs, 'utf8')
  if (!isValidVitePressAppEntry(appCode)) {
    errors.push(`主启动入口 ${expectedAppEntryFile} 缺少 VitePressApp / .lean.js 路由加载器或 #app 挂载调用`)
  } else {
    const appStaticDeps = extractStaticRelativeImports(appCode, appAbs).map((s) => resolve(dirname(appAbs), s))
    const hasHashMapRuntime = appStaticDeps.some(
      (depAbs) => existsSync(depAbs) && hasAstIdentifier(readFileSync(depAbs, 'utf8'), '__VP_HASH_MAP__')
    )
    if (!hasHashMapRuntime) {
      errors.push(`主启动入口 ${expectedAppEntryFile} 的直属静态依赖未接入 __VP_HASH_MAP__ 路由表`)
    }
  }
}

// 1. 核心入口与功能页面
const catalogPages = Object.keys(subjects).map((subject) => ({
  subject,
  host: subjectFile(subject).replace(/\.md$/, '.html')
}))
const corePages = [
  'index.html',
  '404.html',
  ...catalogPages.map(({ host }) => host),
  '03-practice/index.html',
  '03-practice/mistakes/index.html',
  '04-cheat-sheets/index.html',
  '05-logs/index.html',
  'docs/exam-guide.html',
  'docs/study-plan.html',
  'docs/methodology.html'
]
for (const p of corePages) ensureNonEmpty(p)

// 目录分组锚点在初始 HTML 中即应可用，深链接无需等待水合。
for (const { subject, host } of catalogPages) {
  const path = join(dist, host)
  if (!existsSync(path)) continue
  const ids = tokenizeActiveHtml(readFileSync(path, 'utf8'))
    .filter((token) => token.type === 'open')
    .map((token) => token.attrs.get('id'))
  for (const part of orderedParts(subject, 'book')) {
    const id = partAnchorId(part)
    if (ids.filter((value) => value === id).length !== 1) {
      errors.push(`科目目录 ${host} 的初始 HTML 应存在唯一分组锚点 #${id}`)
    }
  }
}

function checkStudyAnchors(html, file, anchors) {
  const ids = tokenizeActiveHtml(html)
    .filter(t => t.type === 'open')
    .map(t => t.attrs.get('id'))
  for (const anchor of anchors) {
    if (ids.filter(id => id === anchor).length !== 1) errors.push(`${file} 应有唯一学习锚点 #${anchor}`)
  }
}

const comparisonPage = '04-cheat-sheets/comparison-tables.html'
const comparisonAnchors = new Set(Array.from({ length: 36 }, (_, i) => 'compare-' + (i + 1)))
for (const c of chapters) {
  const file = JSON.parse(readFileSync(join(root, 'data/quizzes', c.id + '.json'), 'utf8'))
  for (const unit of flatten(file)) {
    if (unit.referenceRow) comparisonAnchors.add(`compare-${unit.reference}-row-${unit.referenceRow}`)
  }
}
checkStudyAnchors(readFileSync(join(dist, comparisonPage), 'utf8'), comparisonPage, comparisonAnchors)

// 2. 全部讲义静态页面与独立转换前令牌级核对 + 层级化残留前缀检测
let totalFlashcardChecks = 0
for (const c of chapters) {
  const relMd = chapterFile(c)
  const relHtml = relMd.replace(/\.md$/, '.html')
  ensureNonEmpty(relHtml)
  const fullHtmlPath = join(dist, relHtml)
  if (!existsSync(fullHtmlPath)) continue

  const mdSource = readFileSync(join(root, relMd), 'utf8')
  const { expectedConverted, expectedEscapedLiteral, expectedWrappedLeadingBracket } = analyzeRawFlashcardTokens(
    rawMdRenderer,
    mdSource
  )
  const html = readFileSync(fullHtmlPath, 'utf8')
  checkStudyAnchors(html, relHtml, [
    'first-question',
    ...c.sections.map((_, i) => 'section-' + (i + 1)),
    ...Array.from({ length: expectedConverted }, (_, i) => 'recall-' + (i + 1))
  ])
  const finishes = html.match(/class="ehr-stop"/g)?.length ?? 0
  if (finishes !== c.sections.length) errors.push(`${c.id} 节末保存点有 ${finishes} 处，预期 ${c.sections.length} 处`)
  const audit = auditFlashcardHtml(html)

  if (!audit.topLevelHeadingFound) {
    errors.push(`章节 ${c.id}（${relHtml}）缺少顶层 #速记卡 标题区块`)
    continue
  }

  if (audit.activeFlashcardIdCount !== 1) {
    errors.push(`章节 ${c.id}（${relHtml}）页面中 id="速记卡" 出现 ${audit.activeFlashcardIdCount} 次（必须唯一为 1）`)
  }

  if (audit.sectionCheckCount === 0 || audit.sectionCheckCount !== expectedConverted) {
    errors.push(
      `章节 ${c.id}（${relHtml}）#速记卡 复选框数（${audit.sectionCheckCount}）与独立转换前预期数（${expectedConverted}）不一致`
    )
  }

  if (audit.pageCheckCount !== audit.sectionCheckCount) {
    errors.push(
      `章节 ${c.id}（${relHtml}）在 #速记卡 之外出现意外的 ehr-flashcard-check（整页 ${audit.pageCheckCount} vs 速记卡 ${audit.sectionCheckCount}）`
    )
  }

  if (audit.malformedWrappedItems > 0) {
    errors.push(`章节 ${c.id}（${relHtml}）#速记卡 存在 ${audit.malformedWrappedItems} 条结构残缺的 ehr-flashcard-li`)
  }

  if (audit.unconvertedTopLiPrefixCount > expectedEscapedLiteral) {
    errors.push(
      `章节 ${c.id}（${relHtml}）#速记卡 顶层列表项存在 ${audit.unconvertedTopLiPrefixCount - expectedEscapedLiteral} 条未转换的残留 [ ] 待办前缀`
    )
  }

  if (audit.wrappedResidualPrefixCount > expectedWrappedLeadingBracket) {
    errors.push(
      `章节 ${c.id}（${relHtml}）#速记卡 已包装复选条内部残留 ${audit.wrappedResidualPrefixCount - expectedWrappedLeadingBracket} 条未剥离的 [ ] 前缀`
    )
  }

  totalFlashcardChecks += audit.sectionCheckCount
}

// 3. 定制插件 local-search-assets.ts 产出的搜索索引双资产（JSON + Gzip）
const jsonFiles = assets.filter((f) => /^search-index\..+\.json$/.test(f))
const binFiles = assets.filter((f) => /^search-index\..+\.bin$/.test(f))

if (jsonFiles.length !== 1 || binFiles.length !== 1) {
  errors.push(`搜索索引资产数量异常：json=${jsonFiles.length}，bin=${binFiles.length}（均应为 1）`)
} else {
  const jsonBuf = readFileSync(join(assetsDir, jsonFiles[0]))
  const binBuf = readFileSync(join(assetsDir, binFiles[0]))
  try {
    const gunzipped = gunzipSync(binBuf)
    if (!gunzipped.equals(jsonBuf)) {
      errors.push('search-index .bin 解压后与 .json 内容不一致')
    }
    JSON.parse(jsonBuf.toString('utf8'))
  } catch (e) {
    errors.push(`搜索索引校验失败：${e.message}`)
  }
}

// 4. 题库按章独立输出，避免小题库被内联到公共脚本。
for (const chapter of chapters) {
  const quizAssets = assets.filter((file) => file.startsWith(`${chapter.id}.`) && file.endsWith('.json'))
  if (quizAssets.length !== 1) errors.push(`章节 ${chapter.id} 的独立题库产物应为 1 份，实际 ${quizAssets.length} 份`)
  else ensureNonEmpty(join('assets', quizAssets[0]))
}

// 5. 确认 srcExclude 内部规划/模板目录未泄露进产物
for (const forbidden of ['openspec', 'templates', 'design-demos', 'refs', 'docs/architecture']) {
  if (existsSync(join(dist, forbidden))) {
    errors.push(`不应发布到站点的内部目录泄露至 dist：${forbidden}/`)
  }
}

// 6. AST 递归追踪真实 module 入口、元数据路由表、专属 .lean.js/.js 与 modulepreload 静态依赖
const parsedEdgesCache = new Map()
const chunkCodeCache = new Map()

function readAssetCode(absPath) {
  if (!chunkCodeCache.has(absPath)) {
    chunkCodeCache.set(absPath, readFileSync(absPath, 'utf8'))
  }
  return chunkCodeCache.get(absPath)
}

function getStaticDeps(absPath) {
  if (!parsedEdgesCache.has(absPath)) {
    const code = readAssetCode(absPath)
    const relSpecs = extractStaticRelativeImports(code, absPath)
    parsedEdgesCache.set(
      absPath,
      relSpecs.map((s) => resolve(dirname(absPath), s))
    )
  }
  return parsedEdgesCache.get(absPath)
}

function expectedPageChunkNames(relHtmlPath) {
  const mdKey = relHtmlPath.replace(/\.html$/, '').replace(/\//g, '_') + '.md'
  const hash = hashmap[mdKey.toLowerCase()]
  if (!hash) return null
  return {
    mdKey,
    hash,
    lean: `${mdKey}.${hash}.lean.js`,
    full: `${mdKey}.${hash}.js`
  }
}

function collectStaticJsForHtml(relHtmlPath) {
  const htmlPath = join(dist, relHtmlPath)
  if (!existsSync(htmlPath)) {
    errors.push(`分包校验未找到页面 HTML：${relHtmlPath}`)
    return ''
  }
  const html = readFileSync(htmlPath, 'utf8')
  const seedFiles = new Set()
  const expectedChunks = expectedPageChunkNames(relHtmlPath)
  if (!expectedChunks) {
    errors.push(`hashmap.json 中未找到页面 ${relHtmlPath} 对应的哈希映射`)
    return ''
  }

  const inspection = inspectHtmlBootstrapAndPreloads(html, {
    base,
    expectedAppEntryFile,
    expectedLeanFile: expectedChunks.lean,
    expectedMdKey: expectedChunks.mdKey,
    expectedHash: expectedChunks.hash,
    metadata
  })

  for (const file of inspection.moduleScriptFiles) {
    const abs = resolve(assetsDir, file)
    if (!existsSync(abs)) errors.push(`页面 ${relHtmlPath} 引用的模块入口脚本不存在：${file}`)
    else seedFiles.add(abs)
  }

  for (const file of inspection.modulePreloadFiles) {
    const abs = resolve(assetsDir, file)
    if (!existsSync(abs)) errors.push(`页面 ${relHtmlPath} modulepreload 脚本不存在：${file}`)
    else seedFiles.add(abs)
  }

  if (inspection.hasExpectedPagePreload) {
    const fullAbs = resolve(assetsDir, expectedChunks.full)
    if (!existsSync(fullAbs)) {
      errors.push(`页面 ${relHtmlPath} 缺少与 ${expectedChunks.lean} 配对的完整页面模块 ${expectedChunks.full}`)
    } else {
      seedFiles.add(fullAbs)
    }
  }

  if (!inspection.hasValidAppBootstrap || !inspection.hasExpectedPagePreload || !inspection.hasMatchingHash) {
    errors.push(
      `页面 ${relHtmlPath} 有效 HTML 入口或预加载校验未通过（主入口=${inspection.hasValidAppBootstrap}，页面预加载=${inspection.hasExpectedPagePreload}，路由哈希=${inspection.hasMatchingHash}）`
    )
  }

  const visited = new Set()
  const queue = [...seedFiles]
  const chunks = []

  while (queue.length > 0) {
    const abs = queue.shift()
    if (visited.has(abs)) continue
    visited.add(abs)
    if (!existsSync(abs)) {
      errors.push(`页面 ${relHtmlPath} 的静态依赖模块缺失：${abs}`)
      continue
    }
    chunks.push(readAssetCode(abs))
    for (const depAbs of getStaticDeps(abs)) {
      if (!visited.has(depAbs)) queue.push(depAbs)
    }
  }

  return chunks.join('\n')
}

const isolatedComponents = [
  { name: 'HomeWorkbench', marker: 'ehr-hero-grid' },
  { name: 'ChapterList', marker: 'ehr-catalog-toolbar' },
  { name: 'MistakeBook', marker: 'ehr-mistakes' },
  { name: 'ProgressIO', marker: 'ehr-io-head' },
  { name: 'StudyPlan', marker: '五阶段备考计划看板' },
  { name: 'Dashboard', marker: 'ehr-dash-grid' }
]

for (const c of chapters) {
  const relHtml = chapterFile(c).replace(/\.md$/, '.html')
  const bundle = collectStaticJsForHtml(relHtml)
  for (const item of isolatedComponents) {
    if (bundle.includes(item.marker)) {
      errors.push(`普通章节页面（${relHtml}）的首载静态依赖图中仍包含 ${item.name} 实现代码`)
    }
  }
}

const expectedHostMappings = [
  { host: 'index.html', allowed: ['HomeWorkbench', 'ProgressIO'] },
  ...catalogPages.map(({ host }) => ({ host, allowed: ['ChapterList'] })),
  { host: '03-practice/mistakes/index.html', allowed: ['MistakeBook', 'ProgressIO'] },
  { host: 'docs/study-plan.html', allowed: ['StudyPlan'] }
]

for (const { host, allowed } of expectedHostMappings) {
  const hostBundle = collectStaticJsForHtml(host)
  for (const item of isolatedComponents) {
    const shouldInclude = allowed.includes(item.name)
    const isIncluded = hostBundle.includes(item.marker)
    if (shouldInclude && !isIncluded) {
      errors.push(`宿主页面（${host}）的静态依赖图中未找到预期的 ${item.name} 组件实现`)
    } else if (!shouldInclude && isIncluded) {
      errors.push(`宿主页面（${host}）的静态依赖图中越界包含了非本页组件 ${item.name}`)
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error('✘ ' + e)
  console.error(`\n构建产物验证失败：${errors.length} 个错误`)
  process.exit(1)
}
console.log(
  `✔ 构建产物验证通过（核心页 ${corePages.length} 个、${chapters.length} 章讲义独立核对 ${totalFlashcardChecks} 个速记卡复选框与独立题库、真实启动入口与双向 AST 分包隔离、搜索索引双资产）`
)
