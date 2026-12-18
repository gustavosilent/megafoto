<script setup lang="ts">
import { panoramaRevision } from '~/shared/navigation'

const { activeMatch, matchSectors, viewCenter, currentZoom } = useMegafotoState()
const emit = defineEmits<{ jump: [index: number] }>()
const expanded = ref(false)
const query = ref('')
const aspect = computed(() => activeMatch.value!.imageHeight / activeMatch.value!.imageWidth)
const screenAspect = ref(1)
function resize() { screenAspect.value = window.innerHeight / window.innerWidth }
onMounted(() => { resize(); window.addEventListener('resize', resize) })
onBeforeUnmount(() => window.removeEventListener('resize', resize))
const options = computed(() => matchSectors.value.map((s, index) => {
  const region = s.region?.revision === panoramaRevision(activeMatch.value!) ? s.region : null
  return { index, text: [s.label, region?.tier, region?.gate, region?.block].filter(Boolean).join(' · ') }
}).filter(item => item.text.toLowerCase().includes(query.value.trim().toLowerCase())))
</script>

<template>
  <div class="relative flex" @keydown.esc="expanded = false">
    <G3Button class="max-[379px]:w-11" aria-label="Mapa" title="Mapa" :aria-expanded="expanded" @click="expanded = !expanded"><G3Icon name="map" /><span class="max-[379px]:sr-only">Mapa</span></G3Button>
    <section v-if="expanded && activeMatch" class="broadcast-panel absolute right-0 top-full mt-2 max-h-[50dvh] w-72 space-y-2 overflow-auto border-[var(--line-strong)] text-sm">
      <p class="font-mono text-[10px] uppercase tracking-widest text-accent">Mapa da arquibancada</p>
      <svg viewBox="0 0 300 100" class="w-full rounded-sm border border-[var(--line)] bg-[var(--bg)]" aria-label="Área visível na foto">
        <circle v-for="s in matchSectors" :key="s.id" :cx="300 * s.x" :cy="100 * s.y / aspect" r="4" fill="var(--celeste-light)" />
        <rect v-for="k in activeMatch.wrapHorizontal ? [-1,0,1] : [0]" :key="k"
          :x="300 * (viewCenter.x + k - 0.5/currentZoom)" :width="300/currentZoom"
          :y="100 * (viewCenter.y - screenAspect / currentZoom / 2) / aspect"
          :height="100 * screenAspect / currentZoom / aspect" fill="#ffffff20" stroke="white" />
      </svg>
      <input v-model="query" maxlength="40" aria-label="Setor, portão ou bloco" class="w-full px-3 py-2 text-sm text-[var(--ink)] placeholder-white/35" placeholder="Setor, portão ou bloco" />
      <div class="space-y-1">
        <G3Button
          v-for="item in options"
          :key="item.index"
          variant="quiet"
          class="block min-h-11 w-full rounded-sm border border-transparent px-2.5 text-left font-condensed font-extrabold uppercase text-[var(--ink)] hover:border-[var(--line)] hover:bg-[var(--surface-raised)] focus-visible:bg-[var(--surface-raised)]"
          @click="emit('jump', item.index); expanded = false"
        >
          {{ item.text }}
        </G3Button>
      </div>
      <p v-if="!options.length" class="py-2 text-xs text-[var(--ink-muted)]">Indisponível. Explora a foto livremente.</p>
    </section>
  </div>
</template>
