<script setup lang="ts">
const paths = {
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0z M15 15l6 6',
  heart: 'M12 21 3.8 13C-2 6 6 0 12 6.5 18 0 26 6 20.2 13Z',
  passport: 'M6 3h12v18H6z M6 17h12 M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  stories: 'M4 4h16v13H10l-5 4v-4H4z M8 9h8 M8 12h5',
  friend: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 20a6 6 0 0 1 12 0 M18 9v6m-3-3h6',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  trophy: 'M7 3h10v6a5 5 0 0 1-10 0z M7 5H3q0 7 5 7 M17 5h4q0 7-5 7 M12 14v6m-4 0h8',
  pin: 'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13z M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
}
defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[name]" />
  </svg>
</template>
