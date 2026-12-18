<script setup lang="ts">
defineProps<{
  variant?: 'secondary' | 'primary' | 'danger' | 'quiet'
  loading?: boolean
  disabled?: boolean
}>()
</script>

<template>
  <button class="g3-action" :class="variant || 'secondary'" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <slot />
  </button>
</template>
