import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

const root = fileURLToPath(new URL('../.vitepress/', import.meta.url))
const dataDirectory = resolve(root, 'data') + sep
const pureThemeFiles = new Set([
  'calendar.ts', 'catalog.ts', 'mistake-identity.ts', 'quiz-core.ts', 'quiz-session.ts',
  'journal-data.ts', 'journal.ts', 'store-data.ts', 'study-state.ts', 'study.ts'
].map((file) => resolve(root, 'theme', file)))
const compilerOptions = { moduleResolution: ts.ModuleResolutionKind.Bundler }

function sourceImports(code, file) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
  const imports = []
  function add(specifier, typeOnly) {
    if (specifier && ts.isStringLiteralLike(specifier)) imports.push({ specifier: specifier.text, typeOnly })
  }
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const names = clause?.namedBindings
      const onlyNamedTypes = names && ts.isNamedImports(names) && names.elements.length > 0 &&
        names.elements.every((item) => item.isTypeOnly)
      add(node.moduleSpecifier, !!(clause?.isTypeOnly || (!clause?.name && onlyNamedTypes)))
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause
      const onlyNamedTypes = names && ts.isNamedExports(names) && names.elements.length > 0 &&
        names.elements.every((item) => item.isTypeOnly)
      add(node.moduleSpecifier, !!(node.isTypeOnly || onlyNamedTypes))
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal, true)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0], false)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return imports
}

function cycleIn(graph) {
  const visited = new Set()
  function visit(file, path) {
    const index = path.indexOf(file)
    if (index !== -1) return [...path.slice(index), file]
    if (visited.has(file)) return
    visited.add(file)
    for (const dependency of graph.get(file)) {
      const cycle = visit(dependency, [...path, file])
      if (cycle) return cycle
    }
  }
  for (const file of graph.keys()) {
    const cycle = visit(file, [])
    if (cycle) return cycle
  }
}

test('纯学习逻辑与内容数据遵守导入边界，运行时模块无环', () => {
  const files = new Set(ts.sys.readDirectory(root, ['.ts', '.mts', '.js', '.mjs', '.vue'], ['**/cache/**', '**/dist/**']))
  const graph = new Map([...files].map((file) => [file, []]))
  const violations = []

  for (const file of files) {
    const code = readFileSync(file, 'utf8')
    const descriptor = file.endsWith('.vue') ? parse(code, { filename: file }).descriptor : null
    const scripts = descriptor ? [descriptor.script?.content, descriptor.scriptSetup?.content] : [code]
    const isDataFile = file.startsWith(dataDirectory)

    for (const script of scripts.filter(Boolean)) {
      for (const { specifier, typeOnly } of sourceImports(script, file)) {
        const relativeImport = specifier.startsWith('.')
        const target = relativeImport && (specifier.endsWith('.vue')
          ? resolve(dirname(file), specifier)
          : ts.resolveModuleName(specifier, file, compilerOptions, ts.sys).resolvedModule?.resolvedFileName)
        const targetIsData = target && target.startsWith(dataDirectory)
        if ((isDataFile && !targetIsData) ||
            (pureThemeFiles.has(file) && !targetIsData && !pureThemeFiles.has(target))) {
          violations.push(`${relative(root, file)} → ${specifier}`)
        }
        if (!typeOnly && files.has(target)) graph.get(file).push(target)
      }
    }
  }

  assert.deepEqual(violations, [], '内容数据只能依赖同层模块，纯学习逻辑只能依赖纯学习逻辑与内容数据')
  for (const file of pureThemeFiles) {
    assert.ok(files.has(file), `架构约束中的纯学习模块不存在：${relative(root, file)}`)
  }
  const cycle = cycleIn(graph)
  if (cycle) assert.fail(`运行时模块存在循环依赖：${cycle.map((file) => relative(root, file)).join(' → ')}`)
})

test('依赖扫描区分类型、运行时及动态导入，并能检测多节点循环', () => {
  assert.deepEqual(sourceImports(`
    // import './comment.ts'
    import './side-effect.ts'
    import { type Foo } from './types.ts'
    import { type Bar, run } from './mixed.ts'
    export type { Foo } from './types.ts'
    export { run } from './mixed.ts'
    type Model = import('./types.ts').Model
    void import('./lazy.vue')
  `, 'sample.ts'), [
    { specifier: './side-effect.ts', typeOnly: false },
    { specifier: './types.ts', typeOnly: true },
    { specifier: './mixed.ts', typeOnly: false },
    { specifier: './types.ts', typeOnly: true },
    { specifier: './mixed.ts', typeOnly: false },
    { specifier: './types.ts', typeOnly: true },
    { specifier: './lazy.vue', typeOnly: false }
  ])
  const graph = new Map([['a', ['b']], ['b', ['c']], ['c', ['a']]])
  assert.deepEqual(cycleIn(graph), ['a', 'b', 'c', 'a'])
  graph.set('c', [])
  assert.equal(cycleIn(graph), undefined)
})
