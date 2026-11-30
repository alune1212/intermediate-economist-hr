// 客户端路由查询参数（location.search）响应式同步，覆盖 SPA 同路径 query 变更与前进/后退
import { ref } from 'vue'

export type CatalogFilter = 'all' | 'star5' | 'changed' | 'todo'

const VALID_FILTERS = new Set<CatalogFilter>(['star5', 'changed', 'todo'])

export const routeSearch = ref('')

export function syncRouteSearch() {
  if (typeof window === 'undefined') return
  routeSearch.value = window.location.search
}

export function parseCatalogFilter(search: string): CatalogFilter {
  const raw = new URLSearchParams(search).get('filter')
  if (raw && VALID_FILTERS.has(raw as CatalogFilter)) {
    return raw as CatalogFilter
  }
  return 'all'
}

export function pushCatalogFilter(next: CatalogFilter) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (next === 'all') {
    url.searchParams.delete('filter')
  } else {
    url.searchParams.set('filter', next)
  }
  const target = `${url.pathname}${url.search}${url.hash}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (target !== current) {
    window.history.pushState(window.history.state ?? {}, '', target)
  }
  routeSearch.value = url.search
}

export function buildCatalogHref(basePath: string, filter: CatalogFilter, hash = ''): string {
  const q = filter === 'all' ? '' : `?filter=${filter}`
  const h = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : ''
  return `${basePath}${q}${h}`
}
