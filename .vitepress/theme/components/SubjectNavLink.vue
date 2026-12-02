<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { navInjectionKey } from 'vitepress/dist/client/theme-default/composables/nav.js'
import { computed, inject, onMounted, ref } from 'vue'
import { subjectFile, subjectLink, subjects, type Subject } from '../../data/chapters'
import { buildCatalogHref, parseCatalogFilter } from '../catalog'
import { routeSearch } from '../navigation'

const props = defineProps<{ subject: Subject; screenMenu?: boolean }>()
const { page } = useData()
const nav = inject(navInjectionKey, null)
const mounted = ref(false)
onMounted(() => (mounted.value = true))

const subject = computed(() => subjects[props.subject])
const link = computed(() => subjectLink(props.subject))
const current = computed(() => page.value.relativePath === subjectFile(props.subject))
const active = computed(() => page.value.relativePath.startsWith(link.value.slice(1)))
const href = computed(() => {
  const catalog = (Object.keys(subjects) as Subject[]).some((key) => page.value.relativePath === subjectFile(key))
  const filter = mounted.value && catalog ? parseCatalogFilter(routeSearch.value) : 'all'
  return withBase(buildCatalogHref(props.subject, filter))
})
</script>

<template>
  <a
    :class="[screenMenu ? 'ehr-screen-subject-link' : 'VPNavBarMenuLink ehr-bar-subject-link', { active }]"
    :href="href"
    :aria-current="current ? 'page' : undefined"
    @click="screenMenu && nav?.closeScreen()"
  >{{ subject.short }}</a>
</template>

<style scoped>
.ehr-bar-subject-link {
  display: flex;
  align-items: center;
  font-size: 14px;
  color: var(--vp-c-text-1);
}

.ehr-screen-subject-link {
  display: block;
  border-bottom: 1px solid var(--vp-c-divider);
  padding: var(--ehr-s-3) 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 24px;
  color: var(--vp-c-text-1);
}

.ehr-screen-subject-link:hover,
.ehr-screen-subject-link.active {
  color: var(--vp-c-brand-1);
}
</style>
