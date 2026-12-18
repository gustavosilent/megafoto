<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import { appendSponsorUtm, formatSponsorAlt } from '~/shared/growth'
import type { FanTag, MatchPayloadResponse, TagsApiResponse, VisitStatsApiResponse } from '~/types/megafoto'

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
  viewCenter,
  showNotice,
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

const requestFetch = useRequestFetch()
const targetId = typeof route.query.tag === 'string' ? route.query.tag.trim() : ''
const { data: target } = await useAsyncData('target:' + targetId, async () =>
  /^[a-f0-9-]{36}$/i.test(targetId) && !route.query.invite
    ? requestFetch<{ tag: FanTag | null }>('/api/tags/' + targetId)
    : { tag: null }
)
const resolvedSlug = target.value?.tag?.match_slug || props.matchSlug
const endpoint = computed(() =>
  resolvedSlug ? `/api/matches/${encodeURIComponent(resolvedSlug)}` : '/api/matches/latest'
)

const { data: matchRes, error: matchError } = await useAsyncData<MatchPayloadResponse>(
  () => `match-payload:${resolvedSlug || 'latest'}`,
  () => $fetch<MatchPayloadResponse>(endpoint.value)
)

if (matchError.value || !matchRes.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Jogo não encontrado.'
  })
}

applyMatchPayload(matchRes.value)
const metrics = provideViewAnalytics(matchRes.value.match.id, isSplashDone)
const hunt = provideHunt(metrics, provideEngagement())
const { playing, target: huntTarget, completed } = hunt
const invitation = provideInvitation()
const { finding, incoming, blocked } = invitation
watch([isPlacementMode, pendingPoint], ([placing, point], [wasPlacing, previous]) => {
  if (finding.value) return
  if (point && point !== previous) metrics.position()
  else if (placing) metrics.start()
  else if (!point && (previous || wasPlacing)) metrics.cancel()
})

const { data: initialTagsRes } = await useAsyncData<TagsApiResponse>(
  () => `match-tags:${matchRes.value!.match.id}`,
  () => requestFetch<TagsApiResponse>('/api/tags', { query: { matchId: matchRes.value!.match.id, limit: 2000 } }),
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
    if (!val?.tags) return
    const linked = target.value?.tag
    const append = linked && linked.match_id === matchRes.value?.match.id && !val.tags.some(t => t.id === linked.id)
    setTags(append ? [...val.tags, linked] : val.tags, val.stats)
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
  ogTitle: () => target.value?.tag ? 'Marcação na arquibancada · ' + resolvedTexts.value.seoTitle : resolvedTexts.value.seoTitle,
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
const archiveQuery = useState('archiveFilter', () => '')
const archiveMatches = computed(() => matchesList.value
  .filter(m => m.isPublished && [m.title, m.venue, m.matchDate].join(' ').toLowerCase().includes(archiveQuery.value.trim().toLowerCase()))
  .sort((a, b) => Date.parse(b.matchDate || '1970') - Date.parse(a.matchDate || '1970')))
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
  metrics.sector(inputMethod)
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

function placeCenter() {
  const match = activeMatch.value
  if (!match || !isPlacementMode.value) return
  const { x, y } = viewCenter.value
  const ratio = y * match.imageWidth / match.imageHeight
  if (ratio < 0.14 || ratio > 0.96) {
    showNotice('Centraliza a arquibancada para marcar tua posição.')
    return
  }
  setPendingPoint({ x, y, xPx: window.innerWidth / 2, yPx: window.innerHeight / 2 })
}

function handleTagSelfCta(): void {
  if (ownTag.value) {
    getGigapixelBridge()?.focusTag(ownTag.value, 'user_click')
    return
  }
  const next = !isPlacementMode.value
  if (next && featuredTimer) clearTimeout(featuredTimer)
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
  if (archiveMenuOpen.value) metrics.archive()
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

const hintKey = 'megafoto_hint_v1'
const offerHint = ref(false)
const showHint = computed(() => offerHint.value && metrics.tileReady.value && isSplashDone.value)
const reducedMotion = ref(false)

function dismissHint() {
  offerHint.value = false
  try { localStorage.setItem(hintKey, '1') } catch { /* Session-only dismissal. */ }
}

function chooseSector(event: Event) {
  const index = Number((event.target as HTMLSelectElement).value)
  dismissHint()
  goToSector(index - sectorIndex.value)
}

watch([isPlacementMode, pendingPoint, activeTag, isSearchOpen], values => {
  if (offerHint.value && values.some(Boolean)) dismissHint()
})

function interaction(event: Event) {
  metrics.interact()
  if (event.isTrusted && document.visibilityState === 'visible' && (target.value?.tag || incoming.value)) {
    metrics.sharedOpen()
  }
}


watch(invitation.link, value => { if (value) metrics.invitation() })

function openFeaturedTag(): void {
  if (playing.value || offerHint.value || route.query.invite || featuredTimer) return
  if (activeTag.value || pendingPoint.value) return
  const deepLinkTagId = typeof route.query.tag === 'string' ? route.query.tag.trim() : ''
  if (deepLinkTagId) {
    const linked = tags.value.find((t) => t.id === deepLinkTagId)
    if (linked) {
      featuredTimer = setTimeout(() => {
        if (isPlacementMode.value || pendingPoint.value || playing.value) return
        getGigapixelBridge()?.focusTag(linked, 'deep_link')
      }, 250)
      return
    }
    return
  }
  const featured = tags.value[0]
  if (!featured) return
  featuredTimer = setTimeout(() => {
    if (!playing.value && !isPlacementMode.value && !pendingPoint.value && !activeTag.value) getGigapixelBridge()?.focusTag(featured, 'auto_featured')
  }, 350)
}

watch(metrics.tileReady, ready => {
  if (ready && route.query.invite) void invitation.resolve()
  if (ready && isSplashDone.value && !isPlacementMode.value) openFeaturedTag()
})

function revealFloatingHud(): void {
  const targets = hudTargets()
  if ($gsap && !reducedMotion.value && targets.length) {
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
  if (metrics.tileReady.value) openFeaturedTag()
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
  metrics.skip()
  introTimeline?.kill()
  introTimeline = null
  finalizeDockedState()
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (playing.value) return hunt.skip()
    if (blocked.value) { blocked.value = null; return }
    if (incoming.value) { incoming.value = null; return }
    if (showHint.value) return dismissHint()
    archiveMenuOpen.value = false
    if (isSearchOpen.value) return setSearchOpen(false)
    if (isPlacementMode.value) return setPlacementMode(false)
    if (posterTag.value) return setPosterTag(null)
    if (pendingPoint.value) return setPendingPoint(null)
    if (activeTag.value) setActiveTag(null)
    return
  }
  const target = event.target as HTMLElement | null
  if (pendingPoint.value || isSearchOpen.value || posterTag.value) return
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') metrics.interact()
  if (event.key === 'ArrowLeft') goToSector(-1, 'keyboard')
  if (event.key === 'ArrowRight') goToSector(1, 'keyboard')
}

onMounted(async () => {
  if (!import.meta.client) return
  window.addEventListener('keydown', handleKeydown)

  if (activeMatch.value) {
    metrics.open()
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
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!hasDeepLinkTag && !route.query.invite) {
    try { offerHint.value = localStorage.getItem(hintKey) !== '1' }
    catch { offerHint.value = true }
  }
  let seenSplashInSession = false
  try {
    seenSplashInSession = sessionStorage.getItem('megafoto_splash_seen') === '1'
    sessionStorage.setItem('megafoto_splash_seen', '1')
  } catch {
    seenSplashInSession = false
  }

  if (!$gsap || reducedMotion.value || route.query.invite || isSplashDone.value || hasDeepLinkTag || seenSplashInSession) {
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
// GSAP targets the native root of each HUD component.
function elementOf(el: Element | import('vue').ComponentPublicInstance | null): HTMLElement | null {
  return el && '$el' in el ? el.$el : el as HTMLElement | null
}
</script>

<template>
  <main
    @pointerdown.capture.once="interaction"
    @wheel.capture.passive.once="interaction"
    @keydown.capture.once="interaction"
    class="relative h-[100dvh] h-screen w-screen select-none overflow-hidden bg-[#050505] font-ui text-[#F8F9FA]">
    <!-- Camada Gigapixel -->
    <div ref="viewerWrapEl" class="absolute inset-0 z-0 opacity-0">
      <ClientOnly>
        <GigapixelViewer />
        <template #fallback>
          <div class="h-full w-full bg-[#050505]" />
        </template>
      </ClientOnly>
    </div>

    <aside
      v-if="showHint"
      aria-label="Me encontrar"
      class="g3-sheet fixed left-1/2 top-1/2 z-50 w-[min(90vw,340px)] -translate-x-1/2 -translate-y-1/2 border-t-2 border-t-[var(--celeste)] p-4 sm:p-5"
    >
      <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
        GREMIO360 • ARQUIBANCADA
      </p>
      <h2 class="mt-1 font-condensed text-2xl font-extrabold uppercase leading-tight text-[var(--ink)]">
        Tu estava lá?
      </h2>
      <p class="mt-1 mb-3 text-sm leading-relaxed text-[var(--ink-muted)]">
        Escolhe teu setor, aproxima a foto e encontra teu lugar.
      </p>
      <select
        aria-label="Me encontrar"
        class="h-11 w-full rounded-sm border border-[var(--celeste)] bg-[var(--celeste)] px-3 font-condensed text-base font-bold uppercase tracking-wide text-[var(--on-celeste)]"
        @change="chooseSector"
      >
        <option value="" selected disabled>Me encontrar</option>
        <option v-for="(sector, i) in matchSectors" :key="sector.id" :value="i">{{ sector.label }}</option>
      </select>
      <G3Button variant="quiet" class="mt-2 h-11 w-full font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)] hover:text-[var(--ink)]" type="button" @click="dismissHint">
        Explorar livremente
      </G3Button>
    </aside>

    <aside
      v-if="blocked"
      class="broadcast-panel fixed inset-x-3 top-24 z-50 mx-auto max-w-sm space-y-3 border-t-2 border-t-[var(--line-strong)] text-center text-sm"
      role="status"
    >
      <p class="font-mono text-[10px] uppercase tracking-widest text-accent">CONVITE PRIVADO</p>
      <template v-if="blocked === 'sender'">
        <h2 class="font-condensed text-xl font-extrabold uppercase text-[var(--ink)]">Tu criou este convite.</h2>
        <p class="text-[var(--ink-muted)]">Só teu amigo pode confirmar a presença. Ele precisa abrir o link no navegador dele.</p>
      </template>
      <template v-else-if="blocked === 'existing'">
        <h2 class="font-condensed text-xl font-extrabold uppercase text-[var(--ink)]">Tu já tem uma marcação neste jogo.</h2>
        <p class="text-[var(--ink-muted)]">Cada navegador pode marcar uma presença por jogo.</p>
      </template>
      <p v-else-if="blocked === 'closed'" class="text-[var(--ink-muted)]">Esse convite expirou ou já foi encerrado.</p>
      <p v-else class="text-[var(--ink-muted)]">Não conseguimos carregar o convite.</p>
      <div class="flex flex-col gap-2 pt-1">
        <G3Button v-if="blocked === 'offline'" class="w-full" @click="invitation.resolve">Tentar novamente</G3Button>
        <G3Button variant="primary" class="w-full" @click="blocked = null">Explorar a foto</G3Button>
      </div>
    </aside>
    <aside
      v-if="incoming"
      class="broadcast-panel fixed inset-x-3 top-24 z-50 mx-auto max-w-sm space-y-3 border-t-2 border-t-[var(--celeste)] text-center text-sm"
    >
      <p class="font-mono text-[10px] uppercase tracking-widest text-accent">CONVITE PRIVADO</p>
      <p class="font-condensed text-xl font-extrabold uppercase text-[var(--ink)]">
        Um amigo te encontrou na foto. É tu?
      </p>
      <div class="space-y-2">
        <G3Button variant="primary" class="w-full" @click="invitation.accept">Sou eu!</G3Button>
        <div class="grid grid-cols-2 gap-2">
          <G3Button class="w-full" @click="invitation.close('decline')">Não sou eu</G3Button>
          <G3Button class="w-full" @click="incoming = null">Explorar a foto</G3Button>
        </div>
        <G3Button
          variant="quiet"
          class="min-h-11 w-full font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] hover:text-[#ffabae]"
          @click="invitation.close('report')"
        >
          Denunciar convite
        </G3Button>
      </div>
    </aside>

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
      class="pointer-events-none fixed left-1/2 top-1/2 z-[61] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display font-extrabold text-[15vw] uppercase italic leading-none tracking-tight text-white"
    >
      {{ resolvedTexts.splashTitle }}
    </div>

    <!-- Barra superior -->
    <G3Header
      :ref="el => topBarEl = elementOf(el)"
      :class="archiveMenuOpen ? 'z-50' : 'z-30'"
      class="fixed inset-x-0 top-0 flex h-11 items-center justify-between gap-2 border-b border-white/10 bg-black/80 px-3 font-mono text-[10px] uppercase tracking-wider backdrop-blur-md sm:h-11 sm:px-4 sm:text-[11px]"
    >
      <div class="flex min-w-0 items-center gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <span class="wordmark shrink-0 whitespace-nowrap text-white">{{ resolvedTexts.headerBrand }}</span>
          <template v-for="(item, sIdx) in activeSponsors" :key="item.slotKey">
            <span class="shrink-0 text-white/35">•</span>
            <a
              v-if="item.href"
              :href="item.href"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-w-0 items-center gap-1.5 text-white/85 transition-colors hover:text-accent"
              @click="handleSponsorClick(sIdx, item.href, item.alt)"
            >
              <img
                v-if="item.slot.image"
                :src="item.slot.image"
                :alt="item.alt"
                class="h-4 w-auto max-w-full min-w-0 object-contain brightness-110 sm:h-[19px]"
              />
              <span v-if="item.slot.text" class="truncate whitespace-nowrap">{{ item.slot.text }}</span>
            </a>
            <span v-else class="inline-flex min-w-0 items-center gap-1.5 text-white/80">
              <img
                v-if="item.slot.image"
                :src="item.slot.image"
                :alt="item.alt"
                class="h-4 w-auto max-w-full min-w-0 object-contain brightness-110 sm:h-[19px]"
              />
              <span v-if="item.slot.text" class="truncate whitespace-nowrap">{{ item.slot.text }}</span>
            </span>
          </template>
        </div>

        <!-- Seletor rápido de jogos publicados (visível quando há 2+ fotos) -->
        <div v-if="matchesList.length > 1" class="relative">
          <G3Button variant="quiet"
            type="button"
            class="rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] text-accent transition-colors hover:border-gremio hover:text-white"
            @click="handleArchiveToggle"
          >
            {{ resolvedTexts.matchesArchiveLabel }} ({{ matchesList.length }}) ▾
          </G3Button>
          <div
            v-if="archiveMenuOpen"
            class="g3-sheet fixed left-3 top-10 z-50 mt-1 max-h-[75dvh] w-[min(90vw,340px)] overflow-auto border border-[var(--line-strong)] p-2 shadow-2xl"
          >
            <input v-model="archiveQuery" aria-label="Filtrar jogos" placeholder="Time, estádio ou data" class="mb-2 w-full px-3 py-2 text-sm" />
            <p v-if="!archiveMatches.length" class="p-3 text-xs text-[var(--ink-muted)]">Nenhum jogo encontrado.</p>
            <NuxtLink
              v-for="item in archiveMatches"
              no-prefetch
              :key="item.id"
              :to="`/${item.slug}`"
              class="flex min-h-11 items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-[11px] transition-colors"
              :class="
                item.id === activeMatch?.id
                  ? 'bg-[var(--celeste)] font-bold text-[var(--on-celeste)]'
                  : 'text-[var(--ink)]/85 hover:bg-[var(--surface-raised)] hover:text-[var(--ink)]'
              "
              @click="handleMatchSwitch(item.slug)"
            >
              <img v-if="item.thumbnail" :src="item.thumbnail" alt="" loading="lazy" class="h-10 w-14 shrink-0 rounded-sm object-cover" @error="($event.target as HTMLImageElement).hidden = true" />
              <span class="min-w-0 flex-1">{{ item.title }}<br />{{ item.venue }} · {{ item.matchDate?.slice(0, 10).split('-').reverse().join('/') || 'Sem data' }}</span>
              <span class="shrink-0 font-mono text-[10px] opacity-80">{{ item.matchTags }} TAGS</span>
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

        <G3Toggle
          type="button"
          :aria-pressed="isPinsVisible"
          aria-label="Mostrar ou ocultar marcações"
          title="Mostrar / ocultar pins"

          @click="handleTogglePins"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-current" />
          <span>PINS</span>
        </G3Toggle>

        <G3Toggle
          type="button"
          :aria-pressed="isVignetteEnabled"
          aria-label="Alternar efeito vinheta"
          title="Alternar foco / vinheta"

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
        </G3Toggle>
      </div>
    </G3Header>

    <!-- Fase 2 — Placar ancorado -->
    <div class="pointer-events-none fixed inset-x-0 top-12 z-40 flex flex-col items-center gap-1.5 px-3 ">
      <G3Scoreboard :ref="el => scoreboardEl = elementOf(el)" class="flex items-stretch gap-1.5 opacity-0">
        <div
          class="relative overflow-hidden rounded-sm border border-white/15 bg-[rgba(22,24,28,0.85)] px-3.5 pb-2 pt-1.5 shadow-2xl backdrop-blur-xl sm:px-5 sm:pb-2.5"
        >
          <div class="flex items-center gap-2 font-condensed text-[24px] font-extrabold uppercase leading-none tracking-tight text-[#F8F9FA] sm:gap-3 sm:text-[40px]">
            <span>{{ resolvedTexts.homeTeam }}</span>
            <span ref="homeScoreEl" class="tabular-nums">{{ resolvedTexts.homeScore }}</span>
            <span class="text-base font-normal text-white/50 sm:text-xl">×</span>
            <span ref="awayScoreEl" class="tabular-nums">{{ resolvedTexts.awayScore }}</span>
            <span>{{ resolvedTexts.awayTeam }}</span>
          </div>
          <span
            class="absolute bottom-0 left-0 h-[3px] w-[52%] bg-gremio [clip-path:polygon(0_0,100%_0,calc(100%-6px)_100%,0_100%)]"
          />
          <span
            class="absolute bottom-0 right-0 h-[3px] w-[46%] bg-white/75 [clip-path:polygon(6px_0,100%_0,100%_100%,0_100%)]"
          />
        </div>
        <div
          class="flex items-center whitespace-nowrap rounded-sm border border-white/15 bg-[rgba(22,24,28,0.85)] px-2.5 font-mono text-xs text-white/75 shadow-2xl backdrop-blur-xl sm:px-3 sm:text-sm"
        >
          [ {{ resolvedTexts.matchMinute }} ]
        </div>
      </G3Scoreboard>

      <!-- Banner guiado quando o torcedor clica em "MARCAR MINHA PRESENÇA" -->
      <div
        v-if="isPlacementMode"
        class="pointer-events-auto flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-2 rounded-sm border border-[var(--celeste)] bg-[var(--scrim)] px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[var(--ink)] shadow-2xl"
      >
        <span class="flex items-center gap-2">
          <span class="h-2 w-2 shrink-0 rounded-full bg-[var(--celeste-light)]" />
          <span>{{ finding ? 'TOQUE NO LUGAR DO TEU AMIGO' : 'TOQUE EM VOCÊ NA ARQUIBANCADA' }}</span>
        </span>
        <div class="flex items-center gap-1.5">
          <G3Button
            variant="quiet"
            type="button"
            class="min-h-9 rounded-sm border border-[var(--line-strong)] bg-[var(--surface-raised)] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[var(--ink)] transition-colors hover:border-[var(--celeste-light)] hover:text-[var(--celeste-light)]"
            @click="placeCenter"
          >
            Usar centro
          </G3Button>
          <G3Button
            variant="quiet"
            type="button"
            class="min-h-9 rounded-sm border border-[var(--line-strong)] bg-[var(--surface-raised)] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
            @click="setPlacementMode(false)"
          >
            CANCELAR
          </G3Button>
        </div>
      </div>
    </div>

    <!-- Aviso de 1 pin por sessão / fora da arquibancada -->
    <G3Notice
      v-if="noticeMessage"
      class="pointer-events-none fixed left-1/2 top-[104px] z-[55] w-[calc(100vw-24px)] max-w-md -translate-x-1/2 rounded-sm border border-[#F5C542]/45 bg-black/85 px-4 py-2.5 text-center font-mono text-[11px] uppercase tracking-wide text-[#F5C542] shadow-2xl backdrop-blur-xl sm:top-[78px]"
    >
      {{ noticeMessage }}
    </G3Notice>

    <aside v-if="playing && huntTarget" class="fixed inset-x-3 top-[148px] md:top-24 z-50 mx-auto max-h-[45dvh] max-w-sm space-y-1.5 overflow-auto broadcast-panel !p-3 border-t-2 border-t-[var(--celeste)] text-center text-sm">
      <select :disabled="hunt.busy.value" v-if="hunt.remaining.value.length > 1" v-model="hunt.selected.value" aria-label="Escolher desafio" class="w-full px-2.5 py-2 text-sm">
        <option disabled value="">Escolher desafio</option>
        <option v-for="item in hunt.remaining.value" :key="item.id" :value="item.id">{{ item.title || item.clue }}</option>
      </select>
      <h2 class="break-words font-condensed text-lg font-extrabold uppercase leading-tight text-accent">{{ huntTarget.title || 'Desafio Tricolor' }}</h2>
      <p class="break-words text-xs leading-snug text-[var(--ink)]">{{ huntTarget.clue }}</p>
      <p v-if="completed" class="text-xs text-[#F5C542]">Acerta de novo para exibir o distintivo na tua marcação.</p>
      <p class="g3-card-section px-2.5 py-1.5 text-xs text-[var(--ink-muted)]" role="status">{{ hunt.feedback.value || (hunt.pin.value ? 'Toca em outro ponto para mover o pin.' : 'Toca na foto para colocar teu pin.') }}</p>
      <div class="flex flex-wrap items-center justify-center gap-2 pt-0.5">
        <G3Button variant="primary" v-if="hunt.pin.value" :disabled="hunt.busy.value" class="flex-1" @click="hunt.confirm">Confirmar pin</G3Button>
        <G3Button v-else class="sr-only focus:not-sr-only" @click="hunt.keyboardPin">Colocar pin no centro</G3Button>
        <G3Button :disabled="hunt.busy.value" @click="hunt.skip">Pular</G3Button>
      </div>
    </aside>
    <SupporterPassport v-if="isSplashDone && !incoming && !blocked && !playing && !archiveMenuOpen" />

    <!-- Fase 3 — Zoom (direita) -->
    <G3ZoomControl
      :ref="el => zoomControlsEl = elementOf(el)"
      class="fixed right-3 top-[calc(102px+env(safe-area-inset-top))] z-30 flex items-center gap-1 has-[[aria-expanded=true]]:z-[52] sm:right-4 md:top-[calc(56px+env(safe-area-inset-top))]"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <G3Button
        type="button"
        aria-label="Aumentar zoom"
        class="w-11 !text-xl !leading-none"
        @click="zoomStep(1.45)"
      >
        +
      </G3Button>
      <G3Button
        type="button"
        aria-label="Diminuir zoom"
        class="w-11 !text-xl !leading-none"
        @click="zoomStep(1 / 1.45)"
      >
        −
      </G3Button>
      <StadiumMap v-if="!isOverlayCardOpen && isSplashDone" @jump="index => goToSector(index - sectorIndex)" />
    </G3ZoomControl>

    <!-- Fase 3 — Dock de Ação & Engajamento (inferior esquerdo) -->
    <div
      v-show="!playing"
      ref="actionDockEl"
      class="viewer-dock fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-3 z-30 flex flex-col items-start gap-2 sm:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] sm:left-4 lg:flex-row lg:items-center"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <G3Button v-if="huntTarget && !isPlacementMode && !isOverlayCardOpen && !showHint && !incoming" :disabled="!hunt.remaining.value.length || hunt.busy.value"
        @click="hunt.start">
        <G3Icon name="trophy" /><span>{{ completed ? (hunt.remaining.value.length ? 'Validar distintivo' : 'Desafio concluído') : 'Desafio Tricolor' }}</span>
        <span v-if="hunt.total.value > 1" class="font-mono text-xs">{{ hunt.count.value }}/{{ hunt.total.value }}</span>
      </G3Button>
      <G3Button v-if="!isPlacementMode && !pendingPoint" type="button" @click="invitation.start">
        <G3Icon name="friend" />Encontrar um amigo
      </G3Button>
      <G3Button v-if="!finding"
        type="button"
        class="sm:text-base"
        :class="ownTag ? 'owner' : 'primary'"
        @click="handleTagSelfCta"
      >
        <G3Icon name="pin" />
        <span>{{ ownTag ? 'VER MINHA MARCAÇÃO' : 'MARCAR MINHA PRESENÇA' }}</span>
      </G3Button>

    </div>

    <!-- Fase 3 — Live stats (inferior direito) -->
    <div
      ref="statsHudEl"
      class="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] right-3 z-30 sm:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] sm:right-4"
      :class="isOverlayCardOpen ? 'max-sm:hidden' : ''"
    >
      <LiveStatsHud />
    </div>

    <!-- Fase 3 — Seletor de setores (barra inferior) -->
    <G3SectorNav
      :ref="el => bottomBarEl = elementOf(el)"
      aria-label="Setores do estádio"
      class="fixed inset-x-0 bottom-0 z-30 grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 border-t border-white/10 bg-black/80 px-2.5 font-mono text-[10px] uppercase tracking-normal backdrop-blur-md sm:h-11 sm:px-4 sm:text-[11px] sm:tracking-wider"
    >
      <G3Button variant="quiet"
        type="button"
        class="flex h-full items-center justify-start gap-1 truncate whitespace-nowrap text-left text-white/55 transition-colors hover:text-white sm:justify-center"
        @click="goToSector(-1)"
      >
        <span aria-hidden="true" class="text-accent">‹</span>
        <span class="sm:hidden">[ {{ prevSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ prevSector.label }} ]</span>
      </G3Button>
      <div class="relative whitespace-nowrap px-2 text-center font-semibold text-white">
        <span
          class="absolute -top-[10px] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[4px] border-b-[5px] border-x-transparent border-b-white sm:-top-[9px]"
        />
        [ {{ currentSector.label }} ]
      </div>
      <G3Button variant="quiet"
        type="button"
        class="flex h-full items-center justify-end gap-1 truncate whitespace-nowrap text-right text-white/55 transition-colors hover:text-white sm:justify-center"
        @click="goToSector(1)"
      >
        <span class="sm:hidden">[ {{ nextSector.shortLabel }} ]</span>
        <span class="hidden sm:inline">[ {{ nextSector.label }} ]</span>
        <span aria-hidden="true" class="text-accent">›</span>
      </G3Button>
    </G3SectorNav>

    <!-- Modal Buscar Torcedor & Ranking por Setor -->
    <FanSearchModal />

    <!-- Modal Compartilhar Pôster -->
    <SharePosterModal />
  </main>
</template>
