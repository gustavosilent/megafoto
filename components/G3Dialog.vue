<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    layout?: 'modal' | 'drawer-left' | 'drawer-right' | 'studio'
  }>(),
  {
    layout: 'modal'
  }
)

const panel = ref<HTMLDialogElement>()
onMounted(() => panel.value?.showModal())
onBeforeUnmount(() => panel.value?.close())
</script>

<template>
  <dialog
    ref="panel"
    class="g3-dialog"
    :class="props.layout !== 'modal' ? `g3-dialog--${props.layout}` : ''"
  >
    <slot />
  </dialog>
</template>
