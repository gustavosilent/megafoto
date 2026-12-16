<script setup lang="ts">
import { computed } from 'vue'
import { useMegafotoState } from '~/composables/useMegafotoState'

const { stats, matchesList, resolvedTexts, currentZoom, viewCenter } = useMegafotoState()

const formattedMatchVisitors = computed(() => stats.value.matchVisitors.toLocaleString('pt-BR'))
const formattedGlobalVisitors = computed(() => stats.value.globalVisitors.toLocaleString('pt-BR'))
const formattedMatchTags = computed(() => stats.value.matchTags.toLocaleString('pt-BR'))
const formattedGlobalTags = computed(() => stats.value.globalTags.toLocaleString('pt-BR'))
const zoomLabel = computed(() => currentZoom.value.toFixed(2))
const coordLabel = computed(
  () => `${viewCenter.value.x.toFixed(3)}, ${viewCenter.value.y.toFixed(3)}`
)

// Avoid repeating identical numbers when only 1 match is published
const showGlobalRows = computed(
  () =>
    matchesList.value.length > 1 ||
    stats.value.globalVisitors !== stats.value.matchVisitors ||
    stats.value.globalTags !== stats.value.matchTags
)
</script>

<template>
  <div class="flex flex-col items-end gap-1.5 font-mono sm:gap-2">
    <!-- Leitura da câmera (com contraste garantido em pill escuro, oculta no mobile para priorizar a foto) -->
    <div
      class="hidden rounded-lg border border-white/10 bg-black/65 px-2.5 py-1 text-right text-[10px] uppercase leading-tight tracking-wider text-white/75 backdrop-blur-md sm:block"
    >
      <p>{{ resolvedTexts.cameraZoomLabel }} [{{ zoomLabel }}X]</p>
      <p class="text-white/55">{{ resolvedTexts.cameraCoordLabel }} {{ coordLabel }}</p>
    </div>

    <!-- Painel ao vivo compacto no mobile, detalhado no desktop -->
    <aside
      aria-label="Estatísticas ao vivo"
      class="rounded-xl border border-white/15 bg-black/70 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl sm:min-w-[196px] sm:px-3.5 sm:py-2.5"
    >
      <div class="mb-1 flex items-center justify-end gap-1.5 sm:mb-1.5 sm:gap-2">
        <span class="text-[10px] font-medium uppercase tracking-wider text-[#009FE3] sm:text-[12px]">
          {{ resolvedTexts.liveBadge }}
        </span>
        <span
          class="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#009FE3] shadow-[0_0_8px_rgba(0,159,227,0.9)] sm:h-2 sm:w-2"
        />
      </div>
      <dl class="space-y-0.5 text-[10px] uppercase tracking-wide sm:text-[11px]">
        <div class="flex justify-between gap-2.5 sm:gap-4">
          <dt class="text-white/60">{{ resolvedTexts.matchVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-[#F8F9FA]">{{ formattedMatchVisitors }}</dd>
        </div>
        <div v-if="showGlobalRows" class="hidden justify-between gap-3 sm:flex sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalVisitors }}</dd>
        </div>
        <div class="flex justify-between gap-2.5 border-t border-white/10 pt-0.5 sm:gap-4 sm:pt-1">
          <dt class="text-white/60">{{ resolvedTexts.matchTagsLabel }}:</dt>
          <dd class="tabular-nums text-[#009FE3]">{{ formattedMatchTags }}</dd>
        </div>
        <div v-if="showGlobalRows" class="hidden justify-between gap-3 sm:flex sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalTagsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalTags }}</dd>
        </div>
      </dl>
    </aside>
  </div>
</template>
