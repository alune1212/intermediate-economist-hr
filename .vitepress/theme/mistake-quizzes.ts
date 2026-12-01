import { computed, shallowReactive, watch } from 'vue'
import { flatten, type QuizFile, type Unit } from './quiz-core.ts'
import type { MistakeRec } from './store.ts'

type ChapterLoad = 'loading' | 'retrying' | 'failed' | Unit[]

export function useMistakeQuizzes(
  records: () => Record<string, MistakeRec> | undefined,
  chapterOrder: string[],
  loadQuiz: (id: string, cache?: RequestCache) => Promise<QuizFile | null>
) {
  const loaded = shallowReactive(new Map<string, ChapterLoad>())
  const chapterIds = computed(() => {
    const ids = new Set(Object.values(records() ?? {}).map((record) => record?.chapter))
    return chapterOrder.filter((id) => ids.has(id))
  })

  async function load(id: string, retry = false) {
    loaded.set(id, retry ? 'retrying' : 'loading')
    try {
      const file = await loadQuiz(id, retry ? 'reload' : undefined)
      loaded.set(id, file ? flatten(file) : 'failed')
    } catch {
      loaded.set(id, 'failed')
    }
  }

  watch(chapterIds, (ids) => {
    for (const id of ids) {
      if (!loaded.has(id)) void load(id)
    }
  }, { immediate: true })

  const loading = computed(() => !records() || chapterIds.value.some((id) => {
    const entry = loaded.get(id)
    return entry === undefined || entry === 'loading' || entry === 'retrying'
  }))
  const failed = computed(() => chapterIds.value.some((id) => {
    const entry = loaded.get(id)
    return entry === 'failed' || entry === 'retrying'
  }))
  const mistakes = computed(() => {
    const current = records()
    return chapterIds.value.flatMap((id) => {
      const entry = loaded.get(id)
      return Array.isArray(entry) ? entry.filter((unit) => current?.[unit.key]?.chapter === id) : []
    })
  })

  async function retryFailed() {
    await Promise.all(chapterIds.value.filter((id) => loaded.get(id) === 'failed').map((id) => load(id, true)))
  }

  return { mistakes, loading, failed, retryFailed }
}
