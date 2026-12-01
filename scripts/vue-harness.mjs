// 轻量内存态 Vue 3 SFC 测试宿主：用 @vue/compiler-sfc + TypeScript CommonJS 编译真实组件并在自定义渲染树上验证交互与无障碍
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'

const nodeRequire = createRequire(import.meta.url)
export const Vue = nodeRequire('vue')

export class TestNode {
  constructor(tag) {
    this.tag = tag
    this.props = {}
    this.style = {}
    this.children = []
    this.parent = null
    this.text = ''
    this.focused = false
    this.open = false
    this.returnValue = ''
    this.value = ''
    this._listeners = new Map()
  }

  getRootNode() {
    return TestNode.activeDocument ?? this
  }

  get isConnected() {
    let cur = this
    while (cur.parent) cur = cur.parent
    return cur.tag === 'ROOT'
  }

  get options() {
    return this.children.filter((child) => child.tag === 'option')
  }

  focus() {
    const self = Vue.toRaw(this)
    if (TestNode.activeDocument) {
      if (TestNode.activeDocument.activeElement) {
        TestNode.activeDocument.activeElement.focused = false
      }
      TestNode.activeDocument.activeElement = self
    }
    self.focused = true
  }

  scrollIntoView(opts) {
    TestNode.lastScrollCall = { node: Vue.toRaw(this), opts }
  }

  showModal() {
    this.open = true
    this.props.open = ''
    const auto = this.find((n) => 'autofocus' in n.props && n.props.autofocus !== false)
    if (auto) auto.focus()
  }

  close(retVal = '') {
    const self = Vue.toRaw(this)
    if (!self.open) return
    self.open = false
    delete self.props.open
    if (retVal !== undefined) self.returnValue = retVal
    // 遵循 WHATWG HTML 标准：dialog.close() 同步置 open=false，但 close 事件通过排队任务异步派发
    globalThis.setTimeout(() => {
      self.dispatchEvent({ type: 'close', target: self, currentTarget: self })
    }, 0)
  }

  setAttribute(k, v) {
    this.props[k] = String(v)
  }

  removeAttribute(k) {
    delete this.props[k]
  }

  getAttribute(k) {
    return Object.hasOwn(this.props, k) ? String(this.props[k]) : null
  }

  hasAttribute(k) {
    return Object.hasOwn(this.props, k)
  }

  addEventListener(type, fn, opts) {
    if (!this._listeners.has(type)) this._listeners.set(type, [])
    const entry = { fn, once: Boolean(opts && typeof opts === 'object' && opts.once) }
    this._listeners.get(type).push(entry)
  }

  removeEventListener(type, fn) {
    const list = this._listeners.get(type)
    if (!list) return
    this._listeners.set(
      type,
      list.filter((x) => x.fn !== fn)
    )
  }

  dispatchEvent(event) {
    const list = [...(this._listeners.get(event.type) ?? [])]
    for (const item of list) {
      if (item.once) this.removeEventListener(event.type, item.fn)
      item.fn(event)
    }
    const handlerName = 'on' + event.type[0].toUpperCase() + event.type.slice(1)
    const propHandler = this.props[handlerName]
    if (typeof propHandler === 'function') {
      propHandler(event)
    }
  }

  click() {
    if (this.props.disabled || this.props['aria-disabled'] === 'true' || this.props['aria-disabled'] === true) {
      return
    }
    this.focus()
    const ev = {
      type: 'click',
      target: this,
      currentTarget: this,
      preventDefault() {}
    }
    this.dispatchEvent(ev)
  }

  textContent() {
    if (this.tag === '#text') return this.text
    if (this.tag === '#comment') return ''
    return this.children.map((c) => c.textContent()).join('')
  }

  findAll(predicate, out = []) {
    for (const c of this.children) {
      if (c.tag !== '#text' && c.tag !== '#comment') {
        if (predicate(c)) out.push(c)
        c.findAll(predicate, out)
      }
    }
    return out
  }

  find(predicate) {
    return this.findAll(predicate)[0] ?? null
  }
}

TestNode.activeDocument = null

export function setupDomGlobals() {
  const storage = new Map()
  const doc = {
    body: new TestNode('BODY'),
    activeElement: null,
    documentElement: { style: {} },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    createElement: (tag) => {
      const node = new TestNode(tag)
      node.click = () => {}
      return node
    }
  }
  doc.activeElement = doc.body
  TestNode.activeDocument = doc

  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  }
  globalThis.document = doc
  globalThis.HTMLElement = TestNode
  globalThis.HTMLDialogElement = TestNode
  globalThis.URL.createObjectURL = () => 'blob:test'
  globalThis.URL.revokeObjectURL = () => {}
  globalThis.window = {
    navigator: { locks: { request: async (_key, task) => task() } },
    location: { pathname: '/intermediate-economist-hr/', search: '', hash: '' },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  }
  globalThis.CSS = {
    supports: () => false
  }
  return { doc, storage }
}

const moduleCache = new Map()

function transpileCommonJs(code, filename) {
  return ts.transpileModule(code, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  }).outputText
}

export function loadVueModule(rawPath) {
  const absPath = resolve(rawPath)
  if (moduleCache.has(absPath)) return moduleCache.get(absPath).exports

  const ext = extname(absPath)
  let jsCode = ''

  if (ext === '.vue') {
    const source = readFileSync(absPath, 'utf8')
    const { descriptor } = parse(source, { filename: absPath })
    const compiled = compileScript(descriptor, {
      id: absPath,
      inlineTemplate: true
    })
    jsCode = transpileCommonJs(compiled.content, absPath + '.ts')
  } else {
    const source = readFileSync(absPath, 'utf8')
    const normalized = source.replace(/import\.meta\.glob<[^>]+>\([^)]+\)/g, '({})')
    jsCode = transpileCommonJs(normalized, absPath)
  }

  const moduleObj = { exports: {} }
  moduleCache.set(absPath, moduleObj)

  const localRequire = (specifier) => {
    if (specifier === 'vue') return Vue
    if (specifier === 'vitepress') {
      return {
        withBase: (p) => `/intermediate-economist-hr${p.startsWith('/') ? p : '/' + p}`,
        useData: () => ({
          isDark: Vue.ref(false),
          page: Vue.ref({ relativePath: 'index.md' })
        }),
        useRoute: () => ({ path: '/intermediate-economist-hr/' }),
        onContentUpdated: () => {}
      }
    }
    const baseDir = dirname(absPath)
    let resolved = resolve(baseDir, specifier)
    if (!extname(resolved)) {
      if (existsSync(resolved + '.ts')) resolved = resolved + '.ts'
      else if (existsSync(resolved + '.vue')) resolved = resolved + '.vue'
      else resolved = resolved + '.js'
    }
    return loadVueModule(resolved)
  }

  const fn = new Function('require', 'exports', 'module', jsCode)
  fn(localRequire, moduleObj.exports, moduleObj)
  return moduleObj.exports
}

export function mountTestComponent(Component, props = {}, slots = {}) {
  const renderer = Vue.createRenderer({
    createElement: (tag) => new TestNode(tag),
    createText: (text) => {
      const n = new TestNode('#text')
      n.text = text
      return n
    },
    createComment: (text) => {
      const n = new TestNode('#comment')
      n.text = text
      return n
    },
    setText: (node, text) => {
      node.text = text
    },
    setElementText: (el, text) => {
      el.children = []
      const t = new TestNode('#text')
      t.text = text
      t.parent = el
      el.children.push(t)
    },
    insert: (child, parent, anchor = null) => {
      if (child.parent) {
        const idx = child.parent.children.indexOf(child)
        if (idx >= 0) child.parent.children.splice(idx, 1)
      }
      child.parent = parent
      if (anchor) {
        const i = parent.children.indexOf(anchor)
        if (i >= 0) {
          parent.children.splice(i, 0, child)
          return
        }
      }
      parent.children.push(child)
    },
    remove: (child) => {
      if (!child.parent) return
      const idx = child.parent.children.indexOf(child)
      if (idx >= 0) child.parent.children.splice(idx, 1)
      child.parent = null
    },
    parentNode: (node) => node.parent,
    nextSibling: (node) => {
      if (!node.parent) return null
      const idx = node.parent.children.indexOf(node)
      return node.parent.children[idx + 1] ?? null
    },
    patchProp: (el, key, _prev, next) => {
      if (key.startsWith('aria-') && typeof next === 'boolean') {
        el.props[key] = String(next)
      } else if (next === undefined || next === null || next === false) {
        delete el.props[key]
      } else {
        el.props[key] = next
      }
    }
  })

  const root = new TestNode('ROOT')
  if (Object.keys(slots).length > 0) {
    const Wrapper = {
      render() {
        return Vue.h(Component, props, slots)
      }
    }
    const app = renderer.createApp(Wrapper)
    const vm = app.mount(root)
    return { root, vm, unmount: () => app.unmount(), nextTick: Vue.nextTick }
  }
  const app = renderer.createApp(Component, props)
  const vm = app.mount(root)
  return { root, vm, unmount: () => app.unmount(), nextTick: Vue.nextTick }
}
