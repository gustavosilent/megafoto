<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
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

const { activeTag, pendingPoint, setActiveTag, setPosterTag } = useMegafotoState()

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
    <div ref="viewerContainerRef" class="relative z-0 h-full w-full cursor-grab active:cursor-grabbing" />

    <!-- Marcadores dos Torcedores sobre a Arquibancada -->
    <div class="pointer-events-none absolute inset-0 z-20 overflow-hidden">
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
