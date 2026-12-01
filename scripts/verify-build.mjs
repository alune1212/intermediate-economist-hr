// 构建产物烟雾验证：核心页面、分章讲义和题库、搜索双资产及内部目录排除
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { chapters, chapterFile } from '../.vitepress/data/chapters.ts'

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

// 1. 核心入口与功能页面
const corePages = [
  'index.html',
  '404.html',
  '01-economics-basics/index.html',
  '02-hr-management/index.html',
  '03-practice/index.html',
  '03-practice/mistakes/index.html',
  '04-cheat-sheets/index.html',
  '05-logs/index.html',
  'docs/exam-guide.html',
  'docs/study-plan.html',
  'docs/methodology.html'
]
for (const p of corePages) ensureNonEmpty(p)

// 2. 全部 56 章讲义静态页面
for (const c of chapters) {
  ensureNonEmpty(chapterFile(c).replace(/\.md$/, '.html'))
}

// 3. 定制插件 local-search-assets.ts 产出的搜索索引双资产（JSON + Gzip）
const assetsDir = join(dist, 'assets')
const assets = existsSync(assetsDir) ? readdirSync(assetsDir) : []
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
for (const forbidden of ['openspec', 'templates', 'design-demos', 'refs']) {
  if (existsSync(join(dist, forbidden))) {
    errors.push(`不应发布到站点的内部目录泄露至 dist：${forbidden}/`)
  }
}

if (errors.length) {
  for (const e of errors) console.error('✘ ' + e)
  console.error(`\n构建产物验证失败：${errors.length} 个错误`)
  process.exit(1)
}
console.log(`✔ 构建产物验证通过（核心页 ${corePages.length} 个、${chapters.length} 章讲义与独立题库、搜索索引双资产）`)
