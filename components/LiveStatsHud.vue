<script setup lang="ts">
import { computed } from 'vue'
import { useMegafotoState } from '~/composables/useMegafotoState'

const { stats, resolvedTexts, currentZoom, viewCenter } = useMegafotoState()

const formattedMatchVisitors = computed(() => stats.value.matchVisitors.toLocaleString('pt-BR'))
const formattedGlobalVisitors = computed(() => stats.value.globalVisitors.toLocaleString('pt-BR'))
const formattedMatchTags = computed(() => stats.value.matchTags.toLocaleString('pt-BR'))
const formattedGlobalTags = computed(() => stats.value.globalTags.toLocaleString('pt-BR'))
const zoomLabel = computed(() => currentZoom.value.toFixed(2))
const coordLabel = computed(
  () => `${viewCenter.value.x.toFixed(3)}, ${viewCenter.value.y.toFixed(3)}`
)
</script>

<template>
  <div class="flex flex-col items-end gap-1.5 font-mono sm:gap-2">
    <!-- Leitura da câmera (valores reais do viewport) -->
    <div class="text-right text-[9px] uppercase leading-tight tracking-wider text-white/45 sm:text-[10px]">
      <p>{{ resolvedTexts.cameraZoomLabel }} [{{ zoomLabel }}X]</p>
      <p>{{ resolvedTexts.cameraCoordLabel }} {{ coordLabel }}</p>
    </div>

    <!-- Painel ao vivo com contadores do jogo + globais da plataforma -->
    <aside
      aria-label="Estatísticas ao vivo"
      class="min-w-[186px] rounded-xl border border-white/15 bg-black/65 px-3 py-2 shadow-2xl backdrop-blur-xl sm:min-w-[208px] sm:px-4 sm:py-3"
    >
      <div class="mb-1.5 flex items-center justify-end gap-2 sm:mb-2">
        <span class="text-[11px] font-medium uppercase tracking-wider text-[#009FE3] sm:text-[13px]">
          {{ resolvedTexts.liveBadge }}
        </span>
        <span
          class="inline-block h-2 w-2 animate-pulse rounded-full bg-[#009FE3] shadow-[0_0_8px_rgba(0,159,227,0.9)]"
        />
      </div>
      <dl class="space-y-0.5 text-[10px] uppercase tracking-wide sm:text-[11px]">
        <div class="flex justify-between gap-3 sm:gap-4">
          <dt class="text-white/60">{{ resolvedTexts.matchVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-[#F8F9FA]">{{ formattedMatchVisitors }}</dd>
        </div>
        <div class="flex justify-between gap-3 sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalVisitors }}</dd>
        </div>
        <div class="flex justify-between gap-3 border-t border-white/10 pt-1 sm:gap-4">
          <dt class="text-white/60">{{ resolvedTexts.matchTagsLabel }}:</dt>
          <dd class="tabular-nums text-[#009FE3]">{{ formattedMatchTags }}</dd>
        </div>
        <div class="flex justify-between gap-3 sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalTagsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalTags }}</dd>
        </div>
      </dl>
    </aside>
  </div>
</template>
