import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

const indexModule = '/@localSearchIndex'

export function localSearchAssets(): Plugin {
  return {
    name: 'local-search-assets',
    apply: 'build',
    transform(code, id, options) {
      if (options?.ssr || !id.startsWith(indexModule)) return

      // VitePress expects each locale loader to resolve to { default: indexJson }.
      if (id === indexModule) {
        return code.replace(/import\('@localSearchIndex[^']+'\)/g, '$&.then(({ default: load }) => load())')
      }

      const statement = this.parse(code).body[0]
      if (statement?.type !== 'ExportDefaultDeclaration' ||
          statement.declaration.type !== 'Literal' ||
          typeof statement.declaration.value !== 'string') {
        this.error('Expected VitePress to export the local search index as a JSON string')
      }

      const index = statement.declaration.value
      const json = this.emitFile({ type: 'asset', name: 'search-index.json', source: index })
      const gzip = this.emitFile({ type: 'asset', name: 'search-index.bin', source: gzipSync(index, { level: 9 }) })

      return `export default async function load() {
        async function readIndex(url, compressed) {
          const response = await fetch(url)
          if (!response.ok) throw new Error('Could not load the search index: ' + response.status)
          const data = compressed
            ? new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
            : response
          return { default: await data.text() }
        }
        if (typeof DecompressionStream === 'function') {
          try {
            return await readIndex(import.meta.ROLLUP_FILE_URL_${gzip}, true)
          } catch {
            // 压缩资源失败时使用内容等价的普通索引。
          }
        }
        return readIndex(import.meta.ROLLUP_FILE_URL_${json}, false)
      }`
    }
  }
}
