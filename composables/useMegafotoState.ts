import { computed, readonly } from 'vue'
import {
  DEFAULT_MATCH_SECTORS,
  DEFAULT_PLATFORM_DICTIONARY,
  resolveMatchTexts
} from '~/shared/defaults'
import type {
  FanTag,
  MatchConfig,
  MatchPayloadResponse,
  MatchSummary,
  PendingTagPoint,
  PlatformDictionary,
  PlatformStats,
  ResolvedMatchTexts
} from '~/types/megafoto'

export interface GigapixelViewerBridge {
  getCanvas: () => HTMLCanvasElement | null
  zoomBy: (factor: number) => void
  flyTo: (x: number, y: number, zoom?: number) => void
  resetHome: () => void
  pointToPixel: (x: number, y: number) => { xPx: number; yPx: number } | null
  focusTag: (
    tag: FanTag,
    source?: 'user_click' | 'auto_featured' | 'deep_link' | 'search' | 'browse'
  ) => void
}

let activeBridge: GigapixelViewerBridge | null = null

export function registerGigapixelBridge(bridge: GigapixelViewerBridge | null): void {
  if (!import.meta.client) return
  activeBridge = bridge
}

export function getGigapixelBridge(): GigapixelViewerBridge | null {
  if (!import.meta.client) return null
  return activeBridge
}

export function useMegafotoState() {
  const activeMatch = useState<MatchConfig | null>('megafoto-active-match', () => null)
  const matchesList = useState<MatchSummary[]>('megafoto-matches-list', () => [])
  const dictionary = useState<PlatformDictionary>('megafoto-dictionary', () => ({
    ...DEFAULT_PLATFORM_DICTIONARY,
    sponsor1: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor1 },
    sponsor2: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor2 }
  }))
  const stats = useState<PlatformStats>('megafoto-stats', () => ({
    matchVisitors: 0,
    globalVisitors: 0,
    matchTags: 0,
    globalTags: 0
  }))
  const tags = useState<FanTag[]>('megafoto-tags', () => [])
  const activeTag = useState<FanTag | null>('megafoto-active-tag', () => null)
  const pendingPoint = useState<PendingTagPoint | null>('megafoto-pending-point', () => null)
  const posterTag = useState<FanTag | null>('megafoto-poster-tag', () => null)
  const isSplashDone = useState<boolean>('megafoto-splash-done', () => false)
  const currentZoom = useState<number>('megafoto-current-zoom', () => 1)
  const isVignetteEnabled = useState<boolean>('megafoto-vignette-enabled', () => true)
  const isPinsVisible = useState<boolean>('megafoto-pins-visible', () => true)
  const isPlacementMode = useState<boolean>('megafoto-placement-mode', () => false)
  const isSearchOpen = useState<boolean>('megafoto-search-open', () => false)
  const justCreatedTagId = useState<string | null>('megafoto-just-created-tag', () => null)
  const viewCenter = useState<{ x: number; y: number }>('megafoto-view-center', () => ({
    x: 0.5,
    y: 0.25
  }))
  const noticeMessage = useState<string | null>('megafoto-notice', () => null)

  let noticeTimer: ReturnType<typeof setTimeout> | null = null

  const resolvedTexts = computed<ResolvedMatchTexts>(() => {
    if (activeMatch.value) {
      return resolveMatchTexts(dictionary.value, activeMatch.value)
    }
    return {
      ...DEFAULT_PLATFORM_DICTIONARY,
      ...dictionary.value,
      sponsor1: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor1, ...dictionary.value.sponsor1 },
      sponsor2: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor2, ...dictionary.value.sponsor2 },
      headerRightTitle: dictionary.value.headerBrand,
      homeTeam: '',
      homeScore: '0',
      awayTeam: '',
      awayScore: '0',
      matchMinute: '',
      venue: '',
      competition: '',
      posterVenue: dictionary.value.headerBrand,
      seoTitle: dictionary.value.siteTitle,
      seoDescription: dictionary.value.siteDescription
    }
  })

  const matchSectors = computed(() =>
    activeMatch.value?.sectors?.length ? activeMatch.value.sectors : DEFAULT_MATCH_SECTORS
  )

  const matchSectorLabels = computed(() => matchSectors.value.map((s) => s.label))

  function showNotice(msg: string): void {
    noticeMessage.value = msg
    if (import.meta.client) {
      if (noticeTimer) clearTimeout(noticeTimer)
      noticeTimer = setTimeout(() => {
        noticeMessage.value = null
      }, 4500)
    }
  }

  function applyMatchPayload(payload: MatchPayloadResponse): void {
    const prevMatchId = activeMatch.value?.id
    activeMatch.value = payload.match
    dictionary.value = {
      ...DEFAULT_PLATFORM_DICTIONARY,
      ...payload.dictionary,
      sponsor1: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor1, ...payload.dictionary.sponsor1 },
      sponsor2: { ...DEFAULT_PLATFORM_DICTIONARY.sponsor2, ...payload.dictionary.sponsor2 }
    }
    stats.value = { ...payload.stats }
    matchesList.value = [...payload.matches]
    if (prevMatchId !== payload.match.id) {
      tags.value = []
      activeTag.value = null
      pendingPoint.value = null
      posterTag.value = null
      isPlacementMode.value = false
      isSearchOpen.value = false
      justCreatedTagId.value = null
    }
  }

  function setStats(next: PlatformStats): void {
    stats.value = {
      matchVisitors: Math.max(0, Math.trunc(next.matchVisitors)),
      globalVisitors: Math.max(0, Math.trunc(next.globalVisitors)),
      matchTags: Math.max(0, Math.trunc(next.matchTags)),
      globalTags: Math.max(0, Math.trunc(next.globalTags))
    }
  }

  function setViewCenter(x: number, y: number): void {
    viewCenter.value = { x, y }
  }

  function setTags(list: FanTag[], nextStats?: PlatformStats): void {
    tags.value = [...list]
    if (nextStats) {
      setStats(nextStats)
    }
  }

  function prependTag(tag: FanTag): void {
    tags.value = [tag, ...tags.value]
    stats.value = {
      ...stats.value,
      matchTags: stats.value.matchTags + 1,
      globalTags: stats.value.globalTags + 1
    }
  }

  function updateTag(updated: FanTag): void {
    tags.value = tags.value.map((item) => (item.id === updated.id ? updated : item))
    if (activeTag.value?.id === updated.id) {
      activeTag.value = updated
    }
    if (posterTag.value?.id === updated.id) {
      posterTag.value = updated
    }
  }

  function removeTag(id: string): void {
    const existed = tags.value.some((item) => item.id === id)
    if (!existed) return
    tags.value = tags.value.filter((item) => item.id !== id)
    stats.value = {
      ...stats.value,
      matchTags: Math.max(0, stats.value.matchTags - 1),
      globalTags: Math.max(0, stats.value.globalTags - 1)
    }
    if (activeTag.value?.id === id) {
      activeTag.value = null
    }
    if (posterTag.value?.id === id) {
      posterTag.value = null
    }
  }

  function setActiveTag(tag: FanTag | null): void {
    activeTag.value = tag
    if (tag) {
      pendingPoint.value = null
    }
  }

  function setPendingPoint(point: PendingTagPoint | null): void {
    pendingPoint.value = point
    if (point) {
      activeTag.value = null
      isPlacementMode.value = false
    }
  }

  function setPosterTag(tag: FanTag | null): void {
    posterTag.value = tag
  }

  function setSplashDone(done: boolean): void {
    isSplashDone.value = done
  }

  function setCurrentZoom(zoom: number): void {
    currentZoom.value = zoom
  }

  function toggleVignette(): void {
    isVignetteEnabled.value = !isVignetteEnabled.value
  }

  function togglePins(): void {
    isPinsVisible.value = !isPinsVisible.value
  }

  function setPlacementMode(active: boolean): void {
    isPlacementMode.value = active
    if (active) {
      activeTag.value = null
      pendingPoint.value = null
      isSearchOpen.value = false
    }
  }

  function setSearchOpen(open: boolean): void {
    isSearchOpen.value = open
    if (open) {
      isPlacementMode.value = false
    }
  }

  function setJustCreatedTagId(id: string | null): void {
    justCreatedTagId.value = id
  }

  return {
    activeMatch: readonly(activeMatch),
    matchesList: readonly(matchesList),
    dictionary: readonly(dictionary),
    resolvedTexts,
    matchSectors,
    matchSectorLabels,
    stats: readonly(stats),
    tags: readonly(tags),
    activeTag: readonly(activeTag),
    pendingPoint: readonly(pendingPoint),
    posterTag: readonly(posterTag),
    isSplashDone: readonly(isSplashDone),
    currentZoom: readonly(currentZoom),
    isVignetteEnabled: readonly(isVignetteEnabled),
    isPinsVisible: readonly(isPinsVisible),
    isPlacementMode: readonly(isPlacementMode),
    isSearchOpen: readonly(isSearchOpen),
    justCreatedTagId: readonly(justCreatedTagId),
    viewCenter: readonly(viewCenter),
    noticeMessage: readonly(noticeMessage),
    applyMatchPayload,
    setStats,
    setViewCenter,
    showNotice,
    setTags,
    prependTag,
    updateTag,
    removeTag,
    setActiveTag,
    setPendingPoint,
    setPosterTag,
    setSplashDone,
    setCurrentZoom,
    toggleVignette,
    togglePins,
    setPlacementMode,
    setSearchOpen,
    setJustCreatedTagId
  }
}
