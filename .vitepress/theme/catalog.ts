import { subjectLink, type Chapter, type Subject } from '../data/chapters.ts'
import { isCompleted, type Status } from './study-state.ts'

export const catalogFilters = {
  all: { label: '全部', matches: () => true },
  star5: { label: '五星高频', matches: (chapter: Chapter) => chapter.stars === 5 },
  changed: { label: '2026 变动', matches: (chapter: Chapter) => chapter.majorChange2026 },
  todo: { label: '未完成', matches: (_chapter: Chapter, status: Status) => !isCompleted(status) }
} as const satisfies Record<string, { label: string; matches: (chapter: Chapter, status: Status) => boolean }>

export type CatalogFilter = keyof typeof catalogFilters
export const catalogFilterKeys = Object.keys(catalogFilters) as readonly CatalogFilter[]

const FILTER_PARAM = 'filter'

export function parseCatalogFilter(search: string): CatalogFilter {
  const value = new URLSearchParams(search).get(FILTER_PARAM)
  return value && Object.hasOwn(catalogFilters, value) ? value as CatalogFilter : 'all'
}

export function writeCatalogFilter(params: URLSearchParams, filter: CatalogFilter) {
  if (filter === 'all') params.delete(FILTER_PARAM)
  else params.set(FILTER_PARAM, filter)
}

export function buildCatalogHref(subject: Subject, filter: CatalogFilter): string {
  const params = new URLSearchParams()
  writeCatalogFilter(params, filter)
  const query = params.toString()
  const path = subjectLink(subject)
  return query ? `${path}?${query}` : path
}
