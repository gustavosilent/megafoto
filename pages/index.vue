<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import type { SiteTextsConfig, TagsApiResponse, VisitStatsApiResponse } from '~/types/megafoto'

interface SectorWaypoint {
  id: string
  label: string
  shortLabel: string
  x: number
  y: number
  zoom: number
}

const SECTORS: SectorWaypoint[] = [
  { id: 'norte', label: 'SETOR NORTE', shortLabel: 'NORTE', x: 0.15, y: 0.31, zoom: 2.6 },
  { id: 'leste', label: 'SETOR LESTE', shortLabel: 'LESTE', x: 0.3, y: 0.2, zoom: 2.6 },
  { id: 'central', label: 'SETOR CENTRAL', shortLabel: 'CENTRAL', x: 0.5, y: 0.25, zoom: 2.2 },
  { id: 'sul', label: 'SETOR SUL', shortLabel: 'SUL', x: 0.7, y: 0.31, zoom: 2.6 },
  { id: 'oeste', label: 'SETOR OESTE', shortLabel: 'OESTE', x: 0.94, y: 0.45, zoom: 2.6 }
]

const {
  tags,
  activeTag,
  pendingPoint,
  posterTag,
  isSplashDone,
  siteTexts,
  noticeMessage,
  setTags,
  setActiveTagsCount,
  setVisitorsCount,
  setSiteTexts,
  setActiveTag,
  setPendingPoint,
  setPosterTag,
  setSplashDone
} = useMegafotoState()

const { $gsap } = useNuxtApp()

const [{ data: initialTagsRes }, { data: initialConfigRes }] = await Promise.all([
  useFetch<TagsApiResponse>('/api/tags', {
    default: (): TagsApiResponse => ({ tags: [], total: 0, visitors: 0, source: 'local' })
  }),
  useFetch<{ texts: SiteTextsConfig }>('/api/config')
])

watch(
  initialTagsRes,
  (val) => {
    if (val?.tags) setTags(val.tags, val.total)
    if (typeof val?.visitors === 'number') setVisitorsCount(val.visitors)
  },
  { immediate: true }
)

watch(
  initialConfigRes,
  (val) => {
    if (val?.texts) setSiteTexts(val.texts)
  },
  { immediate: true }
)

// ---- Seletor de setores (barra inferior) ----
const sectorIndex = ref(3)
const sectorCount = SECTORS.length
const prevSector = computed(() => SECTORS[(sectorIndex.value - 1 + sectorCount) % sectorCount]!)
const currentSector = computed(() => SECTORS[sectorIndex.value]!)
const nextSector = computed(() => SECTORS[(sectorIndex.value + 1) % sectorCount]!)
const isOverlayCardOpen = computed(() => Boolean(activeTag.value || pendingPoint.value))

function goToSector(step: number): void {
  sectorIndex.value = (sectorIndex.value + step + sectorCount) % sectorCount
  const wp = currentSector.value
  setActiveTag(null)
  setPendingPoint(null)
  getGigapixelBridge()?.flyTo(wp.x, wp.y, wp.zoom)
}

function zoomStep(factor: number): void {
  getGigapixelBridge()?.zoomBy(factor)
}

// ---- Refs da coreografia ----
const viewerWrapEl = ref<HTMLElement | null>(null)
const splashBgEl = ref<HTMLElement | null>(null)
const splashWordEl = ref<HTMLElement | null>(null)
const scoreboardEl = ref<HTMLElement | null>(null)
const homeScoreEl = ref<HTMLElement | null>(null)
const awayScoreEl = ref<HTMLElement | null>(null)
const topBarEl = ref<HTMLElement | null>(null)
const bottomBarEl = ref<HTMLElement | null>(null)
const zoomControlsEl = ref<HTMLElement | null>(null)
const statsHudEl = ref<HTMLElement | null>(null)

let introTimeline: ReturnType<NonNullable<typeof $gsap>['timeline']> | null = null
let featuredTimer: ReturnType<typeof setTimeout> | null = null

function hudTargets(): HTMLElement[] {
  return [topBarEl.value, bottomBarEl.value, zoomControlsEl.value, statsHudEl.value].filter(
    (el): el is HTMLElement => Boolean(el)
  )
}

function openFeaturedTag(): void {
  const featured = tags.value[0]
  if (!featured || activeTag.value || pendingPoint.value) return
  featuredTimer = setTimeout(() => {
    getGigapixelBridge()?.focusTag(featured)
  }, 350)
}

function revealFloatingHud(): void {
  const targets = hudTargets()
  if ($gsap && targets.length) {
    $gsap.to(targets, {
      opacity: 1,
      y: 0,
      x: 0,
      duration: 0.65,
      stagger: 0.07,
      ease: 'expo.out',
      clearProps: 'transform'
    })
  } else {
    for (const el of targets) {
      el.style.opacity = '1'
      el.style.transform = 'none'
    }
  }
  openFeaturedTag()
}

function finalizeDockedState(): void {
  setSplashDone(true)
  if (viewerWrapEl.value) {
    viewerWrapEl.value.style.opacity = '1'
    viewerWrapEl.value.style.transform = 'none'
  }
  if (scoreboardEl.value) {
    scoreboardEl.value.style.opacity = '1'
    scoreboardEl.value.style.transform = 'none'
  }
  if (homeScoreEl.value) homeScoreEl.value.textContent = siteTexts.value.homeScore
  if (awayScoreEl.value) awayScoreEl.value.textContent = siteTexts.value.awayScore
  revealFloatingHud()
}

function skipIntro(): void {
  if (isSplashDone.value) return
  introTimeline?.kill()
  introTimeline = null
  finalizeDockedState()
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (posterTag.value) return setPosterTag(null)
    if (pendingPoint.value) return setPendingPoint(null)
    if (activeTag.value) setActiveTag(null)
    return
  }
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowLeft') goToSector(-1)
  if (event.key === 'ArrowRight') goToSector(1)
}

onMounted(async () => {
  if (!import.meta.client) return
  window.addEventListener('keydown', handleKeydown)

  $fetch<VisitStatsApiResponse>('/api/stats/visit', { method: 'POST' })
    .then((res) => {
      setVisitorsCount(res.visitors)
      setActiveTagsCount(res.totalTags)
    })
    .catch(() => {})

  await nextTick()

  if (!$gsap) {
    finalizeDockedState()
    return
  }

  if (viewerWrapEl.value) $gsap.set(viewerWrapEl.value, { opacity: 0, scale: 1.04 })
  if (scoreboardEl.value) $gsap.set(scoreboardEl.value, { opacity: 0, y: 10, scale: 0.92 })
  if (topBarEl.value) $gsap.set(topBarEl.value, { opacity: 0, y: -24 })
  if (bottomBarEl.value) $gsap.set(bottomBarEl.value, { opacity: 0, y: 24 })
  if (zoomControlsEl.value) $gsap.set(zoomControlsEl.value, { opacity: 0, x: 24 })
  if (statsHudEl.value) $gsap.set(statsHudEl.value, { opacity: 0, y: 24 })

  const isMobile = window.innerWidth < 640
  const dockTargetY = -(window.innerHeight / 2 - (isMobile ? 64 : 42))

  introTimeline = $gsap.timeline({
    onComplete: () => {
      setSplashDone(true)
      revealFloatingHud()
    }
  })

  // Fase 1 — Hold na palavra colossal
  introTimeline.to({}, { duration: 0.75 })

  // Fase 2 — Transition & Docking (expo.inOut)
  introTimeline.addLabel('dock')
  if (splashBgEl.value) {
    introTimeline.to(splashBgEl.value, { opacity: 0, duration: 1.15, ease: 'expo.inOut' }, 'dock')
  }
  if (viewerWrapEl.value) {
    introTimeline.to(
      viewerWrapEl.value,
      { opacity: 1, scale: 1, duration: 1.25, ease: 'expo.inOut' },
      'dock'
    )
  }
  if (splashWordEl.value) {
    introTimeline.to(
      splashWordEl.value,
      { y: dockTargetY, scale: 0.13, duration: 1.15, ease: 'expo.inOut' },
      'dock'
    )
    introTimeline.to(splashWordEl.value, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 'dock+=0.8')
  }
  if (scoreboardEl.value) {
    introTimeline.to(
      scoreboardEl.value,
      { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'expo.out' },
      'dock+=0.75'
    )
  }
  if (homeScoreEl.value) {
    introTimeline.fromTo(
      homeScoreEl.value,
      { text: { value: '0' } },
      { text: { value: siteTexts.value.homeScore }, duration: 0.4, ease: 'none' },
      'dock+=0.85'
    )
  }
  if (awayScoreEl.value) {
    introTimeline.fromTo(
      awayScoreEl.value,
      { text: { value: '-' } },
      { text: { value: siteTexts.value.awayScore }, duration: 0.3, ease: 'none' },
      'dock+=0.9'
    )
  }
})

onBeforeUnmount(() => {
  if (import.meta.client) window.removeEventListener('keydown', handleKeydown)
  introTimeline?.kill()
  introTimeline = null
  if (featuredTimer) clearTimeout(featuredTimer)
})
</script>

<template>
  <main class="relative h-[100dvh] h-screen w-screen select-none overflow-hidden bg-[#050505] font-ui text-[#F8F9FA]">
    <!-- Camada Gigapixel -->
    <div ref="viewerWrapEl" class="absolute inset-0 z-0 opacity-0">
      <ClientOnly>
        <GigapixelViewer />
        <template #fallback>
          <div class="h-full w-full bg-[#050505]" />
        </template>
      </ClientOnly>
    </div>

    <!-- Fase 1 — Splash -->
    <div
      v-show="!isSplashDone"
      ref="splashBgEl"
      class="fixed inset-0 z-[60] cursor-pointer bg-black"
      @click="skipIntro"
    />
    <div
      v-show="!isSplashDone"
      ref="splashWordEl"
      class="pointer-events-none fixed left-1/2 top-1/2 z-[61] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display text-[15vw] uppercase italic leading-none tracking-tight text-white"
    >
      {{ siteTexts.splashTitle }}
    </div>

    <!-- Barra superior -->
    <header
      ref="topBarEl"
      class="fixed inset-x-0 top-0 z-30 flex h-8 items-center justify-center border-b border-white/10 bg-black/75 px-3 font-mono text-[10px] uppercase tracking-wider backdrop-blur-md sm:justify-between sm:px-4 sm:text-[11px]"
    >
      <p class="truncate whitespace-nowrap">
        <span class="text-white">{{ siteTexts.headerBrand }}</span>
        <span class="text-white/45"> • {{ siteTexts.headerSub }}</span>
      </p>
      <p class="hidden whitespace-nowrap md:block">
        <span class="text-white">{{ siteTexts.headerRightTitle }}</span>
        <span class="text-white/45"> • {{ siteTexts.headerRightSub }}</span>
      </p>
    </header>

    <!-- Fase 2 — Placar ancorado -->
    <div class="pointer-events-none fixed inset-x-0 top-10 z-40 flex justify-center px-3 sm:top-3">
      <div ref="scoreboardEl" class="flex items-stretch gap-1.5 opacity-0">
        <div
          class="relative overflow-hidden rounded-lg border border-white/15 bg-[rgba(22,24,28,0.85)] px-3.5 pb-2 pt-1.5 shadow-2xl backdrop-blur-xl sm:px-5 sm:pb-2.5"
        >
          <div class="flex items-center gap-2 font-condensed text-[24px] font-extrabold uppercase leading-none tracking-tight text-[#F8F9FA] sm:gap-3 sm:text-[36px]">
            <span>{{ siteTexts.homeTeam }}</span>
            <span ref="homeScoreEl" class="tabular-nums">{{ siteTexts.homeScore }}</span>
            <span class="text-base font-normal text-white/50 sm:text-xl">×</span>
            <span ref="awayScoreEl" class="tabular-nums">{{ siteTexts.awayScore }}</span>
            <span>{{ siteTexts.awayTeam }}</span>
          </div>
          <span
            class="absolute bottom-0 left-0 h-[3px] w-[52%] bg-[#009FE3] [clip-path:polygon(0_0,100%_0,calc(100%-6px)_100%,0_100%)]"
          />
          <span
            class="absolute bottom-0 right-0 h-[3px] w-[46%] bg-white/75 [clip-path:polygon(6px_0,100%_0,100%_100%,0_100%)]"
          />
        </div>
        <div
          class="flex items-center whitespace-nowrap rounded-lg border border-white/15 bg-[rgba(22,24,28,0.85)] px-2.5 font-mono text-xs text-white/75 shadow-2xl backdrop-blur-xl sm:px-3 sm:text-sm"
        >
          [ {{ siteTexts.matchMinute }} ]
        </div>
      </div>
    </div>

    <!-- Aviso de 1 pin por sessão -->
    <div
      v-if="noticeMessage"
      class="pointer-events-none fixed left-1/2 top-[92px] z-[55] w-[calc(100vw-24px)] max-w-md -translate-x-1/2 rounded-xl border border-[#F5C542]/45 bg-black/85 px-4 py-2.5 text-center font-mono text-[11px] uppercase tracking-wide text-[#F5C542] shadow-2xl backdrop-blur-xl sm:top-[76px]"
    >
      {{ noticeMessage }}
    </div>

    <!-- Fase 3 — Zoom (direita) -->
    <div
      ref="zoomControlsEl"
      class="fixed right-3 top-[92px] z-30 flex flex-col gap-1 sm:right-4 sm:top-14"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <button
        type="button"
        aria-label="Aumentar zoom"
        class="flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-black/55 text-lg leading-none text-white/90 backdrop-blur-md transition-colors hover:border-[#009FE3] hover:bg-[#009FE3] hover:text-black"
        @click="zoomStep(1.45)"
      >
        +
      </button>
      <button
        type="button"
        aria-label="Diminuir zoom"
        class="flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-black/55 text-lg leading-none text-white/90 backdrop-blur-md transition-colors hover:border-[#009FE3] hover:bg-[#009FE3] hover:text-black"
        @click="zoomStep(1 / 1.45)"
      >
        −
      </button>
    </div>

    <!-- Fase 3 — Live stats (inferior direito) -->
    <div
      ref="statsHudEl"
      class="fixed bottom-12 right-3 z-30 sm:bottom-11 sm:right-4"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <LiveStatsHud />
    </div>

    <!-- Fase 3 — Seletor de setores (barra inferior) -->
    <nav
      ref="bottomBarEl"
      aria-label="Setores do estádio"
      class="fixed inset-x-0 bottom-0 z-30 grid h-9 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 border-t border-white/10 bg-black/75 px-2.5 font-mono text-[10px] uppercase tracking-normal backdrop-blur-md sm:h-8 sm:px-4 sm:text-[11px] sm:tracking-wider"
    >
      <button
        type="button"
        class="truncate whitespace-nowrap text-left text-white/40 transition-colors hover:text-white/80 sm:text-center"
        @click="goToSector(-1)"
      >
        <span class="sm:hidden">[ {{ prevSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ prevSector.label }} ]</span>
      </button>
      <div class="relative whitespace-nowrap px-2 text-center text-white">
        <span
          class="absolute -top-[9px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[4px] border-b-[5px] border-x-transparent border-b-white"
        />
        [ {{ currentSector.label }} ]
      </div>
      <button
        type="button"
        class="truncate whitespace-nowrap text-right text-white/40 transition-colors hover:text-white/80 sm:text-center"
        @click="goToSector(1)"
      >
        <span class="sm:hidden">[ {{ nextSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ nextSector.label }} ]</span>
      </button>
    </nav>

    <ClientOnly>
      <SharePosterModal />
    </ClientOnly>
  </main>
</template>
