import { readonly } from 'vue'
import type { FanTag, PendingTagPoint, SiteTextsConfig } from '~/types/megafoto'

const DEFAULT_TEXTS: SiteTextsConfig = {
  splashTitle: 'GRÊMIO',
  headerBrand: 'DALEVUELTA',
  headerSub: '360° MEGAFOTOPRO',
  headerRightTitle: 'ARENA DO GRÊMIO',
  headerRightSub: 'DUCKER',
  homeTeam: 'GRE',
  homeScore: '3',
  awayTeam: 'MIR',
  awayScore: '0',
  matchMinute: "84'",
  posterBrand: 'MEGAFOTO // DALEVUELTA // DUCKER',
  posterVenue: 'ARENA DO GRÊMIO'
}

export interface GigapixelViewerBridge {
  getCanvas: () => HTMLCanvasElement | null
  zoomBy: (factor: number) => void
  flyTo: (x: number, y: number, zoom?: number) => void
  resetHome: () => void
  pointToPixel: (x: number, y: number) => { xPx: number; yPx: number } | null
  focusTag: (tag: FanTag) => void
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
  const tags = useState<FanTag[]>('megafoto-tags', () => [])
  const activeTagsCount = useState<number>('megafoto-active-tags-count', () => 0)
  const visitorsCount = useState<number>('megafoto-visitors-count', () => 0)
  const activeTag = useState<FanTag | null>('megafoto-active-tag', () => null)
  const pendingPoint = useState<PendingTagPoint | null>('megafoto-pending-point', () => null)
  const posterTag = useState<FanTag | null>('megafoto-poster-tag', () => null)
  const isSplashDone = useState<boolean>('megafoto-splash-done', () => false)
  const currentZoom = useState<number>('megafoto-current-zoom', () => 1)
  const viewCenter = useState<{ x: number; y: number }>('megafoto-view-center', () => ({
    x: 0.5,
    y: 0.19
  }))
  const siteTexts = useState<SiteTextsConfig>('megafoto-site-texts', () => ({ ...DEFAULT_TEXTS }))
  const noticeMessage = useState<string | null>('megafoto-notice', () => null)

  let noticeTimer: ReturnType<typeof setTimeout> | null = null

  function showNotice(msg: string): void {
    noticeMessage.value = msg
    if (import.meta.client) {
      if (noticeTimer) clearTimeout(noticeTimer)
      noticeTimer = setTimeout(() => {
        noticeMessage.value = null
      }, 4500)
    }
  }

  function setSiteTexts(texts: Partial<SiteTextsConfig>): void {
    siteTexts.value = { ...siteTexts.value, ...texts }
  }

  function setViewCenter(x: number, y: number): void {
    viewCenter.value = { x, y }
  }

  function setTags(list: FanTag[], exactTotal?: number): void {
    tags.value = [...list]
    activeTagsCount.value = typeof exactTotal === 'number' ? exactTotal : list.length
  }

  function prependTag(tag: FanTag): void {
    tags.value = [tag, ...tags.value]
    activeTagsCount.value += 1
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
    activeTagsCount.value = Math.max(0, activeTagsCount.value - 1)
    if (activeTag.value?.id === id) {
      activeTag.value = null
    }
    if (posterTag.value?.id === id) {
      posterTag.value = null
    }
  }

  function setActiveTagsCount(count: number): void {
    activeTagsCount.value = Math.max(0, Math.trunc(count))
  }

  function setVisitorsCount(count: number): void {
    visitorsCount.value = Math.max(0, Math.trunc(count))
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

  return {
    tags: readonly(tags),
    activeTagsCount: readonly(activeTagsCount),
    visitorsCount: readonly(visitorsCount),
    activeTag: readonly(activeTag),
    pendingPoint: readonly(pendingPoint),
    posterTag: readonly(posterTag),
    isSplashDone: readonly(isSplashDone),
    currentZoom: readonly(currentZoom),
    viewCenter: readonly(viewCenter),
    siteTexts: readonly(siteTexts),
    noticeMessage: readonly(noticeMessage),
    setViewCenter,
    setSiteTexts,
    showNotice,
    setTags,
    prependTag,
    updateTag,
    removeTag,
    setActiveTagsCount,
    setVisitorsCount,
    setActiveTag,
    setPendingPoint,
    setPosterTag,
    setSplashDone,
    setCurrentZoom
  }
}
