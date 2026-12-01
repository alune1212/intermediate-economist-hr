<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { navInjectionKey } from 'vitepress/dist/client/theme-default/composables/nav.js'
import { computed, inject, onMounted, ref } from 'vue'
import { subjects, type Subject } from '../../data/chapters'
import { buildCatalogHref, parseCatalogFilter, routeSearch } from '../navigation'

const props = defineProps<{ subject: Subject; screenMenu?: boolean }>()
const { page } = useData()
const nav = inject(navInjectionKey, null)
const mounted = ref(false)
onMounted(() => (mounted.value = true))

const subject = computed(() => subjects[props.subject])
const current = computed(() => page.value.relativePath === `${subject.value.dir}/index.md`)
const active = computed(() => page.value.relativePath.startsWith(`${subject.value.dir}/`))
const href = computed(() => {
  const catalog = Object.values(subjects).some(({ dir }) => page.value.relativePath === `${dir}/index.md`)
  const filter = mounted.value && catalog ? parseCatalogFilter(routeSearch.value) : 'all'
  return buildCatalogHref(withBase(`/${subject.value.dir}/`), filter)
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
