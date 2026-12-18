<script setup lang="ts">
import type OpenSeadragon from 'openseadragon'
import type { Challenge } from '~/types/megafoto'
import { panoramaTiles, type TileConfig } from '~/shared/tileSource'
import { hitTarget } from '~/shared/navigation'

const props = defineProps<{ match: TileConfig, target: Challenge, revision: string }>()
const emit = defineEmits<{ draw: [area: Omit<Challenge, 'id' | 'clue' | 'hint'>] }>()
const host = ref<HTMLElement>()
const testing = ref(props.target.revision === props.revision)
const message = ref('')
const first = ref<{ x: number, y: number }>()
let viewer: OpenSeadragon.Viewer | undefined
let drawOverlay: (() => void) | undefined
function mode(test: boolean) {
  first.value = undefined
  testing.value = test
  message.value = ''
  drawOverlay?.()
}
function choose({ x, y }: { x: number, y: number }) {
  if (x < 0 || x > 1 || y < 0 || y > props.match.imageHeight / props.match.imageWidth) {
    message.value = 'Escolhe um ponto dentro da foto.'
    return
  }
  if (testing.value) {
    message.value = hitTarget(props.target, x, y, props.revision) ? 'Acertou!' : props.target.hint || 'Fora do alvo.'
    return
  }
  if (!first.value) {
    first.value = { x, y }
    message.value = 'Agora escolhe o canto oposto.'
    drawOverlay?.()
    return
  }
  const { x: a, y: b } = first.value
  if (a === x || b === y) {
    message.value = 'A área precisa de largura e altura.'
    return
  }
  emit('draw', { revision: props.revision, left: Math.min(a,x), right: Math.max(a,x),
    top: Math.min(b,y), bottom: Math.max(b,y) })
  mode(true)
  message.value = 'Área marcada. Testa o alvo na foto.'
}
onMounted(async () => {
  const imported = await import('openseadragon')
  if (!host.value) return
  const OSD = imported.default ?? imported
  const v = viewer = OSD({ element: host.value, showNavigationControl: false,
    tileSources: [panoramaTiles(OSD, { ...props.match, wrapHorizontal: false })],
    gestureSettingsMouse: { clickToZoom: false }, gestureSettingsTouch: { clickToZoom: false } })
  drawOverlay = () => {
    v.clearOverlays()
    const { left, right, top, bottom, revision } = props.target
    if (first.value) {
      const pin = document.createElement('span')
      pin.className = 'pointer-events-none h-3 w-3 rounded-full bg-[#F5C542]'
      v.addOverlay(pin, new OSD.Point(first.value.x, first.value.y), OSD.Placement.CENTER)
    } else if (revision === props.revision) {
      for (const [a,b] of (left < right ? [[left,right]] : [[left,1],[0,right]]) as [number,number][]) {
        const box = document.createElement('div')
        box.className = 'pointer-events-none border-2 border-[#33C6FF] bg-[#009FE3]/25'
        v.addOverlay(box, new OSD.Rect(a, top, b-a, bottom-top))
      }
    }
  }
  v.addHandler('open', drawOverlay)
  v.addHandler('tile-load-failed', () => { message.value = 'Falha ao carregar a foto. Confere o endereço dos tiles.' })
  v.addHandler('canvas-click', e => {
    e.preventDefaultAction = true
    if (e.quick) choose(v.viewport.pointFromPixel(e.position, true))
  })
})
onBeforeUnmount(() => viewer?.destroy())
</script>

<template>
  <div class="space-y-2 text-sm">
    <p>{{ testing ? target.clue : 'Arrasta para navegar, usa o zoom e toca em dois cantos opostos do alvo.' }}</p>
    <div ref="host" aria-label="Foto do desafio" class="h-72 w-full bg-black" />
    <div class="flex flex-wrap gap-2">
      <G3Button type="button" aria-label="Ampliar foto" @click="viewer?.viewport.zoomBy(1.5)">+</G3Button>
      <G3Button type="button" aria-label="Reduzir foto" @click="viewer?.viewport.zoomBy(1/1.5)">−</G3Button>
      <G3Button type="button" @click="mode(false)">Redesenhar</G3Button>
      <G3Button type="button" @click="viewer && choose(viewer.viewport.getCenter(true))">Usar centro</G3Button>
    </div>
    <p role="status" class="text-accent">{{ message }}</p>
  </div>
</template>
