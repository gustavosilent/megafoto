<script setup lang="ts">
import { computed } from 'vue'
import { useMegafotoState } from '~/composables/useMegafotoState'

const { visitorsCount, activeTagsCount, currentZoom, viewCenter } = useMegafotoState()

const formattedVisitors = computed(() => visitorsCount.value.toLocaleString('pt-BR'))
const formattedActiveTags = computed(() => activeTagsCount.value.toLocaleString('pt-BR'))
const zoomLabel = computed(() => currentZoom.value.toFixed(2))
const coordLabel = computed(
  () => `${viewCenter.value.x.toFixed(3)}, ${viewCenter.value.y.toFixed(3)}`
)
</script>

<template>
  <div class="flex flex-col items-end gap-1.5 font-mono sm:gap-2">
    <!-- Leitura da câmera (valores reais do viewport) -->
    <div class="text-right text-[9px] uppercase leading-tight tracking-wider text-white/45 sm:text-[10px]">
      <p>CAMERA [{{ zoomLabel }}X]</p>
      <p>CAMERA COORD. {{ coordLabel }}</p>
    </div>

    <!-- Painel ao vivo com contadores reais persistidos -->
    <aside
      aria-label="Estatísticas ao vivo do estádio"
      class="min-w-[164px] rounded-xl border border-white/15 bg-black/65 px-3 py-2 shadow-2xl backdrop-blur-xl sm:min-w-[180px] sm:px-4 sm:py-3"
    >
      <div class="mb-1.5 flex items-center justify-end gap-2 sm:mb-2">
        <span class="text-[11px] font-medium uppercase tracking-wider text-[#009FE3] sm:text-[13px]">LIVE NOW</span>
        <span
          class="inline-block h-2 w-2 animate-pulse rounded-full bg-[#009FE3] shadow-[0_0_8px_rgba(0,159,227,0.9)]"
        />
      </div>
      <dl class="space-y-0.5 text-[11px] uppercase tracking-wide sm:text-[12px]">
        <div class="flex justify-between gap-3 sm:gap-4">
          <dt class="text-white/60">VISITORS:</dt>
          <dd class="tabular-nums text-[#F8F9FA]">{{ formattedVisitors }}</dd>
        </div>
        <div class="flex justify-between gap-3 sm:gap-4">
          <dt class="text-white/60">ACTIVE TAGS:</dt>
          <dd class="tabular-nums text-[#F8F9FA]">{{ formattedActiveTags }}</dd>
        </div>
      </dl>
    </aside>
  </div>
</template>
