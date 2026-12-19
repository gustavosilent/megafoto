<script setup lang="ts">
import { computed } from 'vue'
import { useMegafotoState } from '~/composables/useMegafotoState'

const { stats, matchesList, resolvedTexts, currentZoom, viewCenter } = useMegafotoState()

const expanded = ref(false)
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
    <G3HudReadout
      class="hidden rounded-sm border border-white/10 bg-black/65 px-2.5 py-1 text-right text-[10px] uppercase leading-tight tracking-wider text-white/75 backdrop-blur-md sm:block"
    >
      <p>{{ resolvedTexts.cameraZoomLabel }} [{{ zoomLabel }}X]</p>
      <p class="text-white/55">{{ resolvedTexts.cameraCoordLabel }} {{ coordLabel }}</p>
    </G3HudReadout>

    <!-- Painel de estatísticas compacto no mobile, detalhado no desktop -->
    <aside
      aria-label="Estatísticas do jogo"
      class="rounded-sm border border-white/15 bg-black/70 px-1.5 py-0 shadow-2xl backdrop-blur-xl sm:min-w-[196px] sm:px-3.5 sm:py-2.5"
    >
      <G3Button variant="quiet" type="button" class="flex min-h-11 items-center justify-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-wider text-white/80 sm:hidden" :aria-expanded="expanded" aria-label="Estatísticas do jogo" @click="expanded = !expanded">
        DADOS {{ expanded ? '−' : '+' }}
      </G3Button>
      <dl :class="expanded ? 'max-sm:absolute max-sm:bottom-full max-sm:right-0 max-sm:mb-2 max-sm:w-36 max-sm:rounded-sm max-sm:bg-black/95 max-sm:p-2' : 'max-sm:hidden'" class="space-y-0.5 text-[10px] uppercase tracking-wide sm:text-[11px]">
        <G3StatCounter class="flex justify-between gap-2.5 sm:gap-4">
          <dt class="text-white/60">{{ resolvedTexts.matchVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-[#F8F9FA]">{{ formattedMatchVisitors }}</dd>
        </G3StatCounter>
        <G3StatCounter v-if="showGlobalRows" class="hidden justify-between gap-3 sm:flex sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalVisitorsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalVisitors }}</dd>
        </G3StatCounter>
        <G3StatCounter class="flex justify-between gap-2.5 border-t border-white/10 pt-0.5 sm:gap-4 sm:pt-1">
          <dt class="text-white/60">{{ resolvedTexts.matchTagsLabel }}:</dt>
          <dd class="tabular-nums text-accent">{{ formattedMatchTags }}</dd>
        </G3StatCounter>
        <G3StatCounter v-if="showGlobalRows" class="hidden justify-between gap-3 sm:flex sm:gap-4">
          <dt class="text-white/45">{{ resolvedTexts.globalTagsLabel }}:</dt>
          <dd class="tabular-nums text-white/75">{{ formattedGlobalTags }}</dd>
        </G3StatCounter>
      </dl>
    </aside>
  </div>
</template>
