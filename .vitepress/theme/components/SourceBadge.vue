<script setup lang="ts">
withDefaults(defineProps<{ text: string; kind?: 'law' | 'syllabus' }>(), { kind: 'law' })
</script>

<template>
  <span class="ehr-source-badge" :class="kind">{{ text }}</span>
</template>
