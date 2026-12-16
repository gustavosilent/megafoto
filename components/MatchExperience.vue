<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import { appendSponsorUtm, formatSponsorAlt } from '~/shared/growth'
import type { MatchPayloadResponse, TagsApiResponse, VisitStatsApiResponse } from '~/types/megafoto'

const props = withDefaults(
  defineProps<{
    matchSlug?: string | null
  }>(),
  {
    matchSlug: null
  }
)

const runtimeConfig = useRuntimeConfig()
const route = useRoute()

const {
  activeMatch,
  matchesList,
  matchSectors,
  resolvedTexts,
  tags,
  activeTag,
  pendingPoint,
  posterTag,
  isSplashDone,
  isVignetteEnabled,
  isPinsVisible,
  isPlacementMode,
  isSearchOpen,
  noticeMessage,
  applyMatchPayload,
  setTags,
  setStats,
  setActiveTag,
  setPendingPoint,
  setPosterTag,
  setSplashDone,
  toggleVignette,
  togglePins,
  setPlacementMode,
  setSearchOpen
} = useMegafotoState()

const { $gsap } = useNuxtApp()
const { trackEvent } = useAnalytics()

const endpoint = computed(() =>
  props.matchSlug ? `/api/matches/${encodeURIComponent(props.matchSlug)}` : '/api/matches/latest'
)

const { data: matchRes, error: matchError } = await useAsyncData<MatchPayloadResponse>(
  () => `match-payload:${props.matchSlug || 'latest'}`,
  () => $fetch<MatchPayloadResponse>(endpoint.value)
)

if (matchError.value || !matchRes.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Jogo não encontrado.'
  })
}

applyMatchPayload(matchRes.value)

const { data: initialTagsRes } = await useAsyncData<TagsApiResponse>(
  () => `match-tags:${matchRes.value!.match.id}`,
  () => $fetch<TagsApiResponse>('/api/tags', { query: { matchId: matchRes.value!.match.id } }),
  {
    default: (): TagsApiResponse => ({
      tags: [],
      total: 0,
      stats: matchRes.value!.stats,
      source: matchRes.value!.source
    })
  }
)

watch(
  initialTagsRes,
  (val) => {
    if (val?.tags) setTags(val.tags, val.stats)
  },
  { immediate: true }
)

// SEO dinâmico por partida no SSR
const siteBaseUrl = String(runtimeConfig.public.siteUrl || '').replace(/\/+$/, '')
const canonicalUrl = computed(() =>
  siteBaseUrl ? `${siteBaseUrl}${route.path}` : undefined
)
const ogImageUrl = computed(() => {
  const m = activeMatch.value
  if (!m) return undefined
  const raw = m.previewImageUrl || `${m.tilesBaseUrl.replace(/\/+$/, '')}/0/0/0.jpg`
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw
  return siteBaseUrl ? `${siteBaseUrl}${raw}` : raw
})

useSeoMeta({
  title: () => resolvedTexts.value.seoTitle,
  description: () => resolvedTexts.value.seoDescription,
  ogTitle: () => resolvedTexts.value.seoTitle,
  ogDescription: () => resolvedTexts.value.seoDescription,
  ogType: 'website',
  ogUrl: () => canonicalUrl.value,
  ogImage: () => ogImageUrl.value,
  twitterCard: 'summary_large_image',
  twitterTitle: () => resolvedTexts.value.seoTitle,
  twitterDescription: () => resolvedTexts.value.seoDescription,
  twitterImage: () => ogImageUrl.value
})

useHead(() => ({
  link: canonicalUrl.value ? [{ rel: 'canonical', href: canonicalUrl.value }] : []
}))

// ---- Seletor de setores dinâmico do jogo ----
const sectorIndex = ref(0)
watch(
  matchSectors,
  (list) => {
    const centralIdx = list.findIndex((s) => s.id === 'central')
    sectorIndex.value = centralIdx >= 0 ? centralIdx : Math.min(2, Math.max(0, list.length - 1))
  },
  { immediate: true }
)

const sectorCount = computed(() => matchSectors.value.length)
const prevSector = computed(
  () => matchSectors.value[(sectorIndex.value - 1 + sectorCount.value) % sectorCount.value]!
)
const currentSector = computed(() => matchSectors.value[sectorIndex.value]!)
const nextSector = computed(
  () => matchSectors.value[(sectorIndex.value + 1) % sectorCount.value]!
)
const isOverlayCardOpen = computed(() => Boolean(activeTag.value || pendingPoint.value))
const archiveMenuOpen = ref(false)
const ownTag = computed(() => tags.value.find((t) => t.is_owner) ?? null)

const activeSponsors = computed(() =>
  [resolvedTexts.value.sponsor1, resolvedTexts.value.sponsor2]
    .map((slot, idx) => ({
      slot,
      slotKey: (idx === 0 ? 'sponsor1' : 'sponsor2') as 'sponsor1' | 'sponsor2',
      alt: formatSponsorAlt(slot, idx),
      href: slot.link ? appendSponsorUtm(slot.link, activeMatch.value?.slug, idx === 0 ? 'sponsor1' : 'sponsor2') : ''
    }))
    .filter((item) => Boolean(item.slot && (item.slot.image.trim() || item.slot.text.trim())))
)

function goToSector(step: number, inputMethod: 'click' | 'keyboard' = 'click'): void {
  if (!sectorCount.value) return
  sectorIndex.value = (sectorIndex.value + step + sectorCount.value) % sectorCount.value
  const wp = currentSector.value
  setActiveTag(null)
  setPendingPoint(null)
  trackEvent('sector_navigate', {
    sector_id: wp.id,
    sector_label: wp.label,
    direction: step > 0 ? 'next' : 'prev',
    input_method: inputMethod
  })
  getGigapixelBridge()?.flyTo(wp.x, wp.y, wp.zoom)
}

function zoomStep(factor: number): void {
  trackEvent('zoom_button_click', {
    direction: factor > 1 ? 'in' : 'out'
  })
  getGigapixelBridge()?.zoomBy(factor)
}

function handleToggleVignette(): void {
  toggleVignette()
  trackEvent('vignette_toggle', {
    enabled: isVignetteEnabled.value
  })
}

function handleTogglePins(): void {
  togglePins()
  trackEvent('pins_toggle', {
    enabled: isPinsVisible.value
  })
}

function handleOpenSearch(): void {
  setSearchOpen(true)
  trackEvent('fan_search_open')
}

function handleTagSelfCta(): void {
  if (ownTag.value) {
    getGigapixelBridge()?.focusTag(ownTag.value, 'user_click')
    return
  }
  const next = !isPlacementMode.value
  setPlacementMode(next)
  trackEvent('placement_mode_toggle', { enabled: next })
}

function handleSponsorClick(slotIdx: number, link: string, label: string): void {
  trackEvent('sponsor_click', {
    sponsor_slot: slotIdx === 0 ? 'sponsor1' : 'sponsor2',
    sponsor_url: link,
    sponsor_label: label
  })
}

function handleArchiveToggle(): void {
  archiveMenuOpen.value = !archiveMenuOpen.value
  trackEvent('archive_menu_toggle', {
    open: archiveMenuOpen.value
  })
}

function handleMatchSwitch(targetSlug: string): void {
  archiveMenuOpen.value = false
  trackEvent('match_switch', {
    target_slug: targetSlug
  })
}

// ---- Coreografia GSAP ----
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
const actionDockEl = ref<HTMLElement | null>(null)

let introTimeline: ReturnType<NonNullable<typeof $gsap>['timeline']> | null = null
let featuredTimer: ReturnType<typeof setTimeout> | null = null

function hudTargets(): HTMLElement[] {
  return [
    topBarEl.value,
    bottomBarEl.value,
    zoomControlsEl.value,
    statsHudEl.value,
    actionDockEl.value
  ].filter((el): el is HTMLElement => Boolean(el))
}

function openFeaturedTag(): void {
  if (activeTag.value || pendingPoint.value) return
  const deepLinkTagId = typeof route.query.tag === 'string' ? route.query.tag.trim() : ''
  if (deepLinkTagId) {
    const linked = tags.value.find((t) => t.id === deepLinkTagId)
    if (linked) {
      featuredTimer = setTimeout(() => {
        getGigapixelBridge()?.focusTag(linked, 'deep_link')
      }, 250)
      return
    }
  }
  const featured = tags.value[0]
  if (!featured) return
  featuredTimer = setTimeout(() => {
    getGigapixelBridge()?.focusTag(featured, 'auto_featured')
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
  if (homeScoreEl.value) homeScoreEl.value.textContent = resolvedTexts.value.homeScore
  if (awayScoreEl.value) awayScoreEl.value.textContent = resolvedTexts.value.awayScore
  revealFloatingHud()
}

function skipIntro(): void {
  if (isSplashDone.value) return
  trackEvent('splash_skip')
  introTimeline?.kill()
  introTimeline = null
  finalizeDockedState()
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    archiveMenuOpen.value = false
    if (isSearchOpen.value) return setSearchOpen(false)
    if (isPlacementMode.value) return setPlacementMode(false)
    if (posterTag.value) return setPosterTag(null)
    if (pendingPoint.value) return setPendingPoint(null)
    if (activeTag.value) setActiveTag(null)
    return
  }
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowLeft') goToSector(-1, 'keyboard')
  if (event.key === 'ArrowRight') goToSector(1, 'keyboard')
}

onMounted(async () => {
  if (!import.meta.client) return
  window.addEventListener('keydown', handleKeydown)

  if (activeMatch.value) {
    trackEvent('match_view', {
      tags_count: tags.value.length
    })
    $fetch<VisitStatsApiResponse>('/api/stats/visit', {
      method: 'POST',
      body: { matchId: activeMatch.value.id }
    })
      .then((res) => {
        setStats(res.stats)
      })
      .catch(() => {})
  }

  await nextTick()

  // Skip splash for deep-link (?tag=) arrivals or returning visitors in the same session
  const hasDeepLinkTag = typeof route.query.tag === 'string' && route.query.tag.trim().length > 0
  let seenSplashInSession = false
  try {
    seenSplashInSession = sessionStorage.getItem('megafoto_splash_seen') === '1'
    sessionStorage.setItem('megafoto_splash_seen', '1')
  } catch {
    seenSplashInSession = false
  }

  if (!$gsap || isSplashDone.value || hasDeepLinkTag || seenSplashInSession) {
    finalizeDockedState()
    return
  }

  if (viewerWrapEl.value) $gsap.set(viewerWrapEl.value, { opacity: 0, scale: 1.04 })
  if (scoreboardEl.value) $gsap.set(scoreboardEl.value, { opacity: 0, y: 10, scale: 0.92 })
  if (topBarEl.value) $gsap.set(topBarEl.value, { opacity: 0, y: -24 })
  if (bottomBarEl.value) $gsap.set(bottomBarEl.value, { opacity: 0, y: 24 })
  if (zoomControlsEl.value) $gsap.set(zoomControlsEl.value, { opacity: 0, x: 24 })
  if (statsHudEl.value) $gsap.set(statsHudEl.value, { opacity: 0, y: 24 })
  if (actionDockEl.value) $gsap.set(actionDockEl.value, { opacity: 0, y: 24 })

  const isMobile = window.innerWidth < 640
  const dockTargetY = -(window.innerHeight / 2 - (isMobile ? 64 : 42))

  introTimeline = $gsap.timeline({
    onComplete: () => {
      setSplashDone(true)
      revealFloatingHud()
    }
  })

  introTimeline.to({}, { duration: 0.75 })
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
    introTimeline.to(
      splashWordEl.value,
      { opacity: 0, duration: 0.3, ease: 'power2.out' },
      'dock+=0.8'
    )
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
      { text: { value: resolvedTexts.value.homeScore }, duration: 0.4, ease: 'none' },
      'dock+=0.85'
    )
  }
  if (awayScoreEl.value) {
    introTimeline.fromTo(
      awayScoreEl.value,
      { text: { value: '-' } },
      { text: { value: resolvedTexts.value.awayScore }, duration: 0.3, ease: 'none' },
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
      {{ resolvedTexts.splashTitle }}
    </div>

    <!-- Barra superior -->
    <header
      ref="topBarEl"
      class="fixed inset-x-0 top-0 z-30 flex h-10 items-center justify-between gap-2 border-b border-white/10 bg-black/80 px-3 font-mono text-[10px] uppercase tracking-wider backdrop-blur-md sm:h-9 sm:px-4 sm:text-[11px]"
    >
      <div class="flex min-w-0 items-center gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <span class="shrink-0 whitespace-nowrap font-semibold text-white">{{ resolvedTexts.headerBrand }}</span>
          <template v-for="(item, sIdx) in activeSponsors" :key="item.slotKey">
            <span class="shrink-0 text-white/35">•</span>
            <a
              v-if="item.href"
              :href="item.href"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-w-0 items-center gap-1.5 text-white/85 transition-colors hover:text-[#009FE3]"
              @click="handleSponsorClick(sIdx, item.href, item.alt)"
            >
              <img
                v-if="item.slot.image"
                :src="item.slot.image"
                :alt="item.alt"
                class="h-4 w-auto max-w-[100px] shrink-0 object-contain brightness-110 sm:h-[19px]"
              />
              <span v-if="item.slot.text" class="truncate whitespace-nowrap">{{ item.slot.text }}</span>
            </a>
            <span v-else class="inline-flex min-w-0 items-center gap-1.5 text-white/80">
              <img
                v-if="item.slot.image"
                :src="item.slot.image"
                :alt="item.alt"
                class="h-4 w-auto max-w-[100px] shrink-0 object-contain brightness-110 sm:h-[19px]"
              />
              <span v-if="item.slot.text" class="truncate whitespace-nowrap">{{ item.slot.text }}</span>
            </span>
          </template>
        </div>

        <!-- Seletor rápido de jogos publicados (visível quando há 2+ fotos) -->
        <div v-if="matchesList.length > 1" class="relative">
          <button
            type="button"
            class="rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] text-[#009FE3] transition-colors hover:border-[#009FE3] hover:text-white"
            @click="handleArchiveToggle"
          >
            {{ resolvedTexts.matchesArchiveLabel }} ({{ matchesList.length }}) ▾
          </button>
          <div
            v-if="archiveMenuOpen"
            class="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border border-white/15 bg-black/95 p-1.5 shadow-2xl backdrop-blur-xl"
          >
            <NuxtLink
              v-for="item in matchesList"
              :key="item.id"
              :to="item.isFeatured ? '/' : `/${item.slug}`"
              class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[10px] transition-colors"
              :class="
                item.id === activeMatch?.id
                  ? 'bg-[#009FE3] font-bold text-black'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              "
              @click="handleMatchSwitch(item.slug)"
            >
              <span class="truncate">{{ item.title }}</span>
              <span class="shrink-0 opacity-75">{{ item.matchTags }} TAGS</span>
            </NuxtLink>
          </div>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <p class="hidden whitespace-nowrap lg:block">
          <span class="text-white">{{ resolvedTexts.headerRightTitle }}</span>
          <span v-if="resolvedTexts.headerRightSub" class="text-white/45">
            • {{ resolvedTexts.headerRightSub }}
          </span>
        </p>

        <button
          type="button"
          :aria-pressed="isPinsVisible"
          aria-label="Mostrar ou ocultar marcações"
          title="Mostrar / ocultar pins"
          class="inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[9px] uppercase tracking-wider transition-colors sm:h-6"
          :class="
            isPinsVisible
              ? 'border-[#009FE3]/60 bg-[#009FE3]/15 text-[#009FE3] hover:bg-[#009FE3]/25'
              : 'border-white/15 bg-white/5 text-white/50 hover:border-white/30 hover:text-white/85'
          "
          @click="handleTogglePins"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-current" />
          <span>PINS</span>
        </button>

        <button
          type="button"
          :aria-pressed="isVignetteEnabled"
          aria-label="Alternar efeito vinheta"
          title="Alternar foco / vinheta"
          class="inline-flex h-7 items-center gap-1 rounded border px-2 font-mono text-[9px] uppercase tracking-wider transition-colors sm:h-6"
          :class="
            isVignetteEnabled
              ? 'border-[#009FE3]/60 bg-[#009FE3]/15 text-[#009FE3] hover:bg-[#009FE3]/25'
              : 'border-white/15 bg-white/5 text-white/50 hover:border-white/30 hover:text-white/85'
          "
          @click="handleToggleVignette"
        >
          <svg
            viewBox="0 0 16 16"
            class="h-3 w-3 shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5.5" />
            <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />
          </svg>
          <span class="hidden sm:inline">FOCO</span>
        </button>
      </div>
    </header>

    <!-- Fase 2 — Placar ancorado -->
    <div class="pointer-events-none fixed inset-x-0 top-12 z-40 flex flex-col items-center gap-1.5 px-3 sm:top-3">
      <div ref="scoreboardEl" class="flex items-stretch gap-1.5 opacity-0">
        <div
          class="relative overflow-hidden rounded-lg border border-white/15 bg-[rgba(22,24,28,0.85)] px-3.5 pb-2 pt-1.5 shadow-2xl backdrop-blur-xl sm:px-5 sm:pb-2.5"
        >
          <div class="flex items-center gap-2 font-condensed text-[24px] font-extrabold uppercase leading-none tracking-tight text-[#F8F9FA] sm:gap-3 sm:text-[36px]">
            <span>{{ resolvedTexts.homeTeam }}</span>
            <span ref="homeScoreEl" class="tabular-nums">{{ resolvedTexts.homeScore }}</span>
            <span class="text-base font-normal text-white/50 sm:text-xl">×</span>
            <span ref="awayScoreEl" class="tabular-nums">{{ resolvedTexts.awayScore }}</span>
            <span>{{ resolvedTexts.awayTeam }}</span>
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
          [ {{ resolvedTexts.matchMinute }} ]
        </div>
      </div>

      <!-- Banner guiado quando o torcedor clica em "MARCAR MINHA PRESENÇA" -->
      <div
        v-if="isPlacementMode"
        class="pointer-events-auto flex items-center gap-2.5 rounded-full border border-[#009FE3]/70 bg-black/90 px-4 py-2 font-mono text-[10px] uppercase tracking-wider text-white shadow-2xl backdrop-blur-xl sm:text-[11px]"
      >
        <span class="h-2 w-2 animate-ping rounded-full bg-[#33C6FF]" />
        <span>TOQUE EM VOCÊ NA ARQUIBANCADA</span>
        <button
          type="button"
          class="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[9px] text-white/85 transition-colors hover:bg-white/20"
          @click="setPlacementMode(false)"
        >
          CANCELAR
        </button>
      </div>
    </div>

    <!-- Aviso de 1 pin por sessão / fora da arquibancada -->
    <div
      v-if="noticeMessage"
      class="pointer-events-none fixed left-1/2 top-[104px] z-[55] w-[calc(100vw-24px)] max-w-md -translate-x-1/2 rounded-xl border border-[#F5C542]/45 bg-black/85 px-4 py-2.5 text-center font-mono text-[11px] uppercase tracking-wide text-[#F5C542] shadow-2xl backdrop-blur-xl sm:top-[78px]"
    >
      {{ noticeMessage }}
    </div>

    <!-- Fase 3 — Zoom (direita) -->
    <div
      ref="zoomControlsEl"
      class="fixed right-3 top-[102px] z-30 flex flex-col gap-1.5 sm:right-4 sm:top-14"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <button
        type="button"
        aria-label="Aumentar zoom"
        class="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-black/65 text-xl leading-none text-white/90 backdrop-blur-md transition-colors hover:border-[#009FE3] hover:bg-[#009FE3] hover:text-black sm:h-9 sm:w-9"
        @click="zoomStep(1.45)"
      >
        +
      </button>
      <button
        type="button"
        aria-label="Diminuir zoom"
        class="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-black/65 text-xl leading-none text-white/90 backdrop-blur-md transition-colors hover:border-[#009FE3] hover:bg-[#009FE3] hover:text-black sm:h-9 sm:w-9"
        @click="zoomStep(1 / 1.45)"
      >
        −
      </button>
    </div>

    <!-- Fase 3 — Dock de Ação & Engajamento (inferior esquerdo) -->
    <div
      ref="actionDockEl"
      class="fixed bottom-14 left-3 z-30 flex flex-col items-start gap-2 sm:bottom-12 sm:left-4 sm:flex-row sm:items-center"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <button
        type="button"
        class="flex h-10 items-center gap-2 rounded-xl px-3.5 font-condensed text-sm font-extrabold uppercase tracking-wide shadow-2xl transition-all sm:h-11 sm:px-4 sm:text-base"
        :class="
          isPlacementMode
            ? 'border border-[#33C6FF] bg-white text-black'
            : ownTag
              ? 'border border-[#F5C542]/70 bg-black/80 text-[#F5C542] backdrop-blur-xl hover:bg-[#F5C542] hover:text-black'
              : 'bg-[#009FE3] text-black hover:bg-white'
        "
        @click="handleTagSelfCta"
      >
        <span
          class="inline-block h-2 w-2 rounded-full"
          :class="ownTag ? 'bg-[#F5C542]' : 'bg-black'"
        />
        <span>{{ ownTag ? 'VER MINHA MARCAÇÃO' : 'MARCAR MINHA PRESENÇA' }}</span>
      </button>

      <button
        type="button"
        aria-label="Buscar torcedor na foto"
        class="flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-black/75 px-3.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white/90 shadow-2xl backdrop-blur-xl transition-colors hover:border-[#009FE3] hover:text-white sm:h-11 sm:text-[11px]"
        @click="handleOpenSearch"
      >
        <svg
          class="h-3.5 w-3.5 shrink-0 text-[#009FE3]"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          aria-hidden="true"
        >
          <circle cx="9" cy="9" r="6" />
          <path d="M14 14l4 4" stroke-linecap="round" />
        </svg>
        <span>BUSCAR TORCEDOR</span>
      </button>
    </div>

    <!-- Fase 3 — Live stats (inferior direito) -->
    <div
      ref="statsHudEl"
      class="fixed bottom-14 right-3 z-30 sm:bottom-12 sm:right-4"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <LiveStatsHud />
    </div>

    <!-- Fase 3 — Seletor de setores (barra inferior) -->
    <nav
      ref="bottomBarEl"
      aria-label="Setores do estádio"
      class="fixed inset-x-0 bottom-0 z-30 grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 border-t border-white/10 bg-black/80 px-2.5 font-mono text-[10px] uppercase tracking-normal backdrop-blur-md sm:h-9 sm:px-4 sm:text-[11px] sm:tracking-wider"
    >
      <button
        type="button"
        class="flex h-full items-center justify-start gap-1 truncate whitespace-nowrap text-left text-white/55 transition-colors hover:text-white sm:justify-center"
        @click="goToSector(-1)"
      >
        <span aria-hidden="true" class="text-[#009FE3]">‹</span>
        <span class="sm:hidden">[ {{ prevSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ prevSector.label }} ]</span>
      </button>
      <div class="relative whitespace-nowrap px-2 text-center font-semibold text-white">
        <span
          class="absolute -top-[10px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[4px] border-b-[5px] border-x-transparent border-b-white sm:-top-[9px]"
        />
        [ {{ currentSector.label }} ]
      </div>
      <button
        type="button"
        class="flex h-full items-center justify-end gap-1 truncate whitespace-nowrap text-right text-white/55 transition-colors hover:text-white sm:justify-center"
        @click="goToSector(1)"
      >
        <span class="sm:hidden">[ {{ nextSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ nextSector.label }} ]</span>
        <span aria-hidden="true" class="text-[#009FE3]">›</span>
      </button>
    </nav>

    <!-- Modal Buscar Torcedor & Ranking por Setor -->
    <FanSearchModal />

    <!-- Modal Compartilhar Pôster -->
    <SharePosterModal />
  </main>
</template>
