<script setup lang="ts">
withDefaults(defineProps<{ text: string; kind?: 'law' | 'syllabus' }>(), { kind: 'law' })
</script>

<template>
  <span v-if="false" class="ehr-source-badge" :class="kind">{{ text }}</span>
</template>
