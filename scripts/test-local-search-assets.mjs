import assert from 'node:assert/strict'
import test from 'node:test'
import { localSearchAssets } from '../.vitepress/local-search-assets.ts'

const jsonUrl = 'search-index.json'
const gzipUrl = 'search-index.bin'
const index = JSON.stringify({ documentCount: 1 })
const assets = new Map()
const loaderCode = localSearchAssets().transform.call({
  parse: () => ({ body: [{ type: 'ExportDefaultDeclaration', declaration: { type: 'Literal', value: index } }] }),
  emitFile({ name, source }) {
    assets.set(name, source)
    return name === jsonUrl ? 'json' : 'gzip'
  }
}, `export default ${JSON.stringify(index)}`, '/@localSearchIndexRoot')
const { default: loadIndex } = await import('data:text/javascript,' + encodeURIComponent(loaderCode
  .replaceAll('import.meta.ROLLUP_FILE_URL_json', JSON.stringify(jsonUrl))
  .replaceAll('import.meta.ROLLUP_FILE_URL_gzip', JSON.stringify(gzipUrl))))

function mockResponses(t, gzip = () => new Response(assets.get(gzipUrl)), json = () => new Response(assets.get(jsonUrl))) {
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => url === gzipUrl ? gzip() : json())
  return () => fetch.mock.calls.map(({ arguments: [url] }) => url)
}

test('压缩搜索索引可用时只请求 Gzip 并流式解压', async (t) => {
  const requests = mockResponses(t)
  assert.deepEqual(await loadIndex(), { default: index })
  assert.deepEqual(requests(), [gzipUrl])
})

test('浏览器没有解压 API 时直接请求 JSON', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'DecompressionStream')
  Object.defineProperty(globalThis, 'DecompressionStream', { configurable: true, value: undefined })
  t.after(() => Object.defineProperty(globalThis, 'DecompressionStream', original))
  const requests = mockResponses(t)
  assert.deepEqual(await loadIndex(), { default: index })
  assert.deepEqual(requests(), [jsonUrl])
})

test('Gzip 请求、读取或解压失败时使用内容等价的 JSON', async (t) => {
  const failures = [
    ['网络错误', () => { throw new TypeError('网络不可用') }],
    ['HTTP 404', () => new Response(null, { status: 404 })],
    ['读取中断', () => new Response(new ReadableStream({
      start(controller) { controller.error(new TypeError('响应中断')) }
    }))],
    ['损坏的 Gzip', () => new Response('无效的压缩流')]
  ]
  for (const [name, gzipResponse] of failures) {
    await t.test(name, async (subtest) => {
      const requests = mockResponses(subtest, gzipResponse)
      assert.deepEqual(await loadIndex(), { default: index })
      assert.deepEqual(requests(), [gzipUrl, jsonUrl])
    })
  }
})

test('压缩与 JSON 索引均失败时仍向搜索框拒绝加载', async (t) => {
  const requests = mockResponses(t, () => new Response(null, { status: 404 }), () => new Response(null, { status: 503 }))
  await assert.rejects(loadIndex(), /Could not load the search index: 503/)
  assert.deepEqual(requests(), [gzipUrl, jsonUrl])
})
