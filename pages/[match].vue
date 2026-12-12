<script setup lang="ts">
import { computed } from 'vue'

const route = useRoute()
const matchSlug = computed(() => String(route.params.match || '').trim().toLowerCase())
</script>

<template>
  <MatchExperience :key="matchSlug" :match-slug="matchSlug" />
</template>
