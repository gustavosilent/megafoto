<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useGigapixel } from '~/composables/useGigapixel'
import { useMegafotoState } from '~/composables/useMegafotoState'
import type { FanTag } from '~/types/megafoto'

const viewerContainerRef = ref<HTMLElement | null>(null)
const viewportWidth = ref(1280)
const viewportHeight = ref(720)

const {
  projectedMarkers,
  activeMarkerPosition,
  pendingPixelPosition,
  focusTag
} = useGigapixel(viewerContainerRef)

const {
  activeTag,
  currentZoom,
  isVignetteEnabled,
  isPinsVisible,
  isPlacementMode,
  pendingPoint,
  setActiveTag,
  setPosterTag
} = useMegafotoState()

const vignetteOpacity = computed(() =>
  isVignetteEnabled.value ? Math.max(0.72, Math.min(1, 1 - (currentZoom.value - 1.5) * 0.05)) : 0
)

function syncViewportSize(): void {
  if (!import.meta.client) return
  viewportWidth.value = viewerContainerRef.value?.clientWidth || window.innerWidth
  viewportHeight.value = viewerContainerRef.value?.clientHeight || window.innerHeight
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  syncViewportSize()
  window.addEventListener('resize', syncViewportSize)
  if (viewerContainerRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(syncViewportSize)
    resizeObserver.observe(viewerContainerRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewportSize)
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
})

function handleSelectTag(tag: FanTag): void {
  focusTag(tag)
}

function handleCloseTag(): void {
  setActiveTag(null)
}

function handleGeneratePoster(tag: FanTag): void {
  setPosterTag(tag)
}
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-[#050505]">
    <!-- OpenSeadragon Gigapixel Canvas -->
    <div
      ref="viewerContainerRef"
      class="relative z-0 h-full w-full"
      :class="isPlacementMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'"
    />

    <!-- Vinheta / Spotlight sutil para focar o olhar no centro -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
      :style="{
        opacity: vignetteOpacity,
        background:
          'radial-gradient(ellipse 68% 66% at 50% 50%, rgba(5, 5, 5, 0) 46%, rgba(5, 5, 5, 0.22) 68%, rgba(5, 5, 5, 0.48) 86%, rgba(5, 5, 5, 0.68) 100%), linear-gradient(to bottom, rgba(5, 5, 5, 0.28) 0%, rgba(5, 5, 5, 0) 15%, rgba(5, 5, 5, 0) 85%, rgba(5, 5, 5, 0.34) 100%)'
      }"
    />

    <!-- Marcadores dos Torcedores sobre a Arquibancada -->
    <div v-if="isPinsVisible" class="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <UserTag
        v-for="marker in projectedMarkers"
        :key="marker.key"
        :tag="marker.tag"
        :x-px="marker.xPx"
        :y-px="marker.yPx"
        :is-open="false"
        :show-marker="true"
        :viewport-width="viewportWidth"
        :viewport-height="viewportHeight"
        @select="handleSelectTag"
      />
    </div>

    <!-- Modal Aberto do Torcedor Selecionado (Acima dos Marcadores) -->
    <div class="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <UserTag
        v-if="activeTag && activeMarkerPosition"
        :tag="activeTag"
        :x-px="activeMarkerPosition.xPx"
        :y-px="activeMarkerPosition.yPx"
        :is-open="true"
        :show-marker="false"
        :viewport-width="viewportWidth"
        :viewport-height="viewportHeight"
        @close="handleCloseTag"
        @generate-poster="handleGeneratePoster"
      />
    </div>

    <!-- Formulário de Nova Marcação ao Clicar em Ponto Livre -->
    <TagForm
      v-if="pendingPoint && pendingPixelPosition"
      :x-px="pendingPixelPosition.xPx"
      :y-px="pendingPixelPosition.yPx"
      :viewport-width="viewportWidth"
      :viewport-height="viewportHeight"
    />
  </div>
</template>
