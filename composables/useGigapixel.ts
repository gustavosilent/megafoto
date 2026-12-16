import type OpenSeadragon from 'openseadragon'
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useAnalytics } from './useAnalytics'
import { registerGigapixelBridge, useMegafotoState } from './useMegafotoState'
import type { FanTag, MatchConfig, ProjectedMarker } from '~/types/megafoto'

function wrapUnitX(val: number): number {
  const wrapped = ((val % 1) + 1) % 1
  return wrapped === 1 ? 0 : wrapped
}

export function useGigapixel(containerRef: Ref<HTMLElement | null>) {
  const projectedMarkers = ref<ProjectedMarker[]>([])
  const activeMarkerPosition = ref<{ xPx: number; yPx: number } | null>(null)
  const pendingPixelPosition = ref<{ xPx: number; yPx: number } | null>(null)

  const {
    activeMatch,
    resolvedTexts,
    tags,
    activeTag,
    pendingPoint,
    isPlacementMode,
    setActiveTag,
    setPendingPoint,
    setPlacementMode,
    setCurrentZoom,
    setViewCenter,
    showNotice
  } = useMegafotoState()
  const { trackEvent } = useAnalytics()

  let osdViewer: OpenSeadragon.Viewer | null = null
  let osdNs: typeof OpenSeadragon | null = null
  let activeImageAspect = 0.5
  let isMounted = false
  let hasUserInteracted = false
  let lastInteractionType: 'drag' | 'scroll_zoom' | 'pinch_zoom' | 'double_click_zoom' | 'pan' = 'pan'
  let exploreDebounceTimer: ReturnType<typeof setTimeout> | null = null
  let exploreMoveCount = 0

  function scheduleExploreTelemetry(): void {
    if (!hasUserInteracted || !osdViewer || !osdViewer.world.getItemCount()) return
    if (exploreDebounceTimer) clearTimeout(exploreDebounceTimer)
    exploreDebounceTimer = setTimeout(() => {
      if (!osdViewer || !osdViewer.world.getItemCount()) return
      const wrapHorizontal = activeMatch.value?.wrapHorizontal ?? true
      const center = osdViewer.viewport.getCenter(true)
      const cx = wrapHorizontal ? wrapUnitX(center.x) : Math.min(1, Math.max(0, center.x))
      const cy = Math.min(activeImageAspect, Math.max(0, center.y))
      exploreMoveCount += 1
      trackEvent('viewer_explore', {
        interaction_type: lastInteractionType,
        zoom_level: Number(osdViewer.viewport.getZoom(true).toFixed(2)),
        center_x: Number(cx.toFixed(3)),
        center_y: Number(cy.toFixed(3)),
        move_number: exploreMoveCount
      })
    }, 900)
  }

  function destroyOsd(): void {
    if (exploreDebounceTimer) {
      clearTimeout(exploreDebounceTimer)
      exploreDebounceTimer = null
    }
    hasUserInteracted = false
    exploreMoveCount = 0
    registerGigapixelBridge(null)
    if (osdViewer) {
      osdViewer.destroy()
      osdViewer = null
    }
    projectedMarkers.value = []
    activeMarkerPosition.value = null
    pendingPixelPosition.value = null
  }

  function syncBounds(imageWidth: number, imageAspect: number): void {
    if (!osdViewer) return
    const container = osdViewer.container
    const cw = container?.clientWidth || window.innerWidth || 1
    const ch = container?.clientHeight || window.innerHeight || 1

    const containerAspect = ch / cw
    const minZ = Math.max(0.4, containerAspect / imageAspect)
    const maxZ = Math.max(14, (imageWidth / Math.max(320, cw)) * 2.5)

    const vp = osdViewer.viewport as OpenSeadragon.Viewport & {
      minZoomLevel: number
      maxZoomLevel: number
    }
    vp.minZoomLevel = minZ
    vp.maxZoomLevel = maxZ
    vp.applyConstraints(true)
  }

  function resolveClosestWrappedPoint(x: number, y: number): { xPx: number; yPx: number } | null {
    if (!osdViewer || !osdNs || !osdViewer.world.getItemCount()) return null
    const wrapHorizontal = activeMatch.value?.wrapHorizontal ?? true
    let targetX = x

    if (wrapHorizontal) {
      const curCenter = osdViewer.viewport.getCenter(true)
      const curBase = Math.floor(curCenter.x)
      const candidates = [curBase - 1 + x, curBase + x, curBase + 1 + x]
      let bestDist = Infinity
      for (const candidate of candidates) {
        const dist = Math.abs(candidate - curCenter.x)
        if (dist < bestDist) {
          bestDist = dist
          targetX = candidate
        }
      }
    }

    const px = osdViewer.viewport.pixelFromPoint(new osdNs.Point(targetX, y), true)
    return { xPx: px.x, yPx: px.y }
  }

  function updateProjections(): void {
    if (!osdViewer || !osdNs || !osdViewer.world.getItemCount()) return

    const wrapHorizontal = activeMatch.value?.wrapHorizontal ?? true
    setCurrentZoom(osdViewer.viewport.getZoom(true))
    const center = osdViewer.viewport.getCenter(true)
    setViewCenter(wrapHorizontal ? wrapUnitX(center.x) : Math.min(1, Math.max(0, center.x)), center.y)

    const bounds = osdViewer.viewport.getBoundsNoRotate(true)
    const minX = bounds.x - 0.05
    const maxX = bounds.x + bounds.width + 0.05
    const nextMarkers: ProjectedMarker[] = []

    for (const tag of tags.value) {
      if (tag.y < bounds.y - 0.08 || tag.y > bounds.y + bounds.height + 0.08) continue

      const startWrap = wrapHorizontal ? Math.ceil(minX - tag.x) : 0
      const endWrap = wrapHorizontal ? Math.floor(maxX - tag.x) : 0

      for (let k = startWrap; k <= endWrap; k++) {
        const virtualX = tag.x + k
        if (!wrapHorizontal && (virtualX < minX || virtualX > maxX)) continue
        const px = osdViewer.viewport.pixelFromPoint(new osdNs.Point(virtualX, tag.y), true)
        nextMarkers.push({
          key: `${tag.id}:w${k}`,
          tag,
          xPx: px.x,
          yPx: px.y
        })
      }
    }

    projectedMarkers.value = nextMarkers

    if (activeTag.value) {
      activeMarkerPosition.value = resolveClosestWrappedPoint(activeTag.value.x, activeTag.value.y)
    } else {
      activeMarkerPosition.value = null
    }

    if (pendingPoint.value) {
      pendingPixelPosition.value = resolveClosestWrappedPoint(
        pendingPoint.value.x,
        pendingPoint.value.y
      )
    } else {
      pendingPixelPosition.value = null
    }
  }

  function focusTag(
    tag: FanTag,
    source: 'user_click' | 'auto_featured' | 'deep_link' | 'search' | 'browse' = 'user_click'
  ): void {
    setActiveTag(tag)
    if (source !== 'auto_featured') {
      trackEvent('tag_pin_select', {
        tag_sector: tag.sector,
        is_owner: Boolean(tag.is_owner),
        source
      })
    }
    if (!osdViewer || !osdNs) return
    const wrapHorizontal = activeMatch.value?.wrapHorizontal ?? true
    let bestX = tag.x

    if (wrapHorizontal) {
      const curCenter = osdViewer.viewport.getCenter(true)
      const curBase = Math.floor(curCenter.x)
      const candidates = [curBase - 1 + tag.x, curBase + tag.x, curBase + 1 + tag.x]
      let bestDist = Infinity
      for (const candidate of candidates) {
        const d = Math.abs(candidate - curCenter.x)
        if (d < bestDist) {
          bestDist = d
          bestX = candidate
        }
      }
    }

    const targetY = Math.min(activeImageAspect, Math.max(0, tag.y))
    osdViewer.viewport.panTo(new osdNs.Point(bestX, targetY), false)
    if (osdViewer.viewport.getZoom(true) < 2.2) {
      osdViewer.viewport.zoomTo(2.4, new osdNs.Point(bestX, targetY), false)
    }
    osdViewer.viewport.applyConstraints()
    updateProjections()
  }

  async function initMatchViewer(
    match: Pick<
      MatchConfig,
      'imageWidth' | 'imageHeight' | 'tileSize' | 'tilesBaseUrl' | 'wrapHorizontal'
    >
  ): Promise<void> {
    if (!import.meta.client || !isMounted || !containerRef.value) return
    destroyOsd()

    if (!osdNs) {
      const imported = await import('openseadragon')
      osdNs = ((imported as unknown as { default?: typeof OpenSeadragon }).default ??
        imported) as unknown as typeof OpenSeadragon
    }

    const OSD = osdNs
    const imageWidth = match.imageWidth
    const imageHeight = match.imageHeight
    const tileSize = match.tileSize || 256
    const tilesBaseUrl = match.tilesBaseUrl.replace(/\/+$/, '')
    const wrapHorizontal = match.wrapHorizontal
    activeImageAspect = imageHeight / imageWidth

    const xyzMaxZoom = Math.max(0, Math.ceil(Math.log2(Math.max(imageWidth, imageHeight) / tileSize)))
    const osdMaxLevel = Math.max(0, Math.ceil(Math.log2(Math.max(imageWidth, imageHeight))))
    const osdMinLevel = Math.max(0, osdMaxLevel - xyzMaxZoom)

    const tileSource = new OSD.TileSource({
      width: imageWidth,
      height: imageHeight,
      tileSize,
      minLevel: osdMinLevel,
      maxLevel: osdMaxLevel
    })

    tileSource.getTileUrl = (level: number, x: number, y: number): string => {
      const z = Math.min(xyzMaxZoom, Math.max(0, level - osdMinLevel))
      const scale = 1 / 2 ** (xyzMaxZoom - z)
      const cols = Math.max(1, Math.ceil((imageWidth * scale) / tileSize))
      const rows = Math.max(1, Math.ceil((imageHeight * scale) / tileSize))
      const resolvedX = wrapHorizontal ? ((x % cols) + cols) % cols : Math.min(cols - 1, Math.max(0, x))
      const clampedY = Math.min(rows - 1, Math.max(0, y))
      return `${tilesBaseUrl}/${z}/${resolvedX}/${clampedY}.jpg`
    }

    const viewer = OSD({
      element: containerRef.value,
      tileSources: [tileSource],
      drawer: 'canvas',
      crossOriginPolicy: 'Anonymous',
      springStiffness: 15,
      animationTime: 0.4,
      zoomPerScroll: 1.35,
      wrapHorizontal,
      wrapVertical: false,
      panHorizontal: true,
      panVertical: true,
      visibilityRatio: 1.0,
      constrainDuringPan: true,
      homeFillsViewer: true,
      showNavigationControl: false,
      showNavigator: false,
      maxImageCacheCount: 400,
      gestureSettingsMouse: {
        clickToZoom: false,
        dblClickToZoom: true,
        flickEnabled: true
      },
      gestureSettingsTouch: {
        clickToZoom: false,
        dblClickToZoom: true,
        pinchToZoom: true,
        flickEnabled: true
      }
    })

    osdViewer = viewer

    registerGigapixelBridge({
      getCanvas: () => (viewer.drawer?.canvas as HTMLCanvasElement | undefined) ?? null,
      zoomBy: (factor: number) => {
        const vp = viewer.viewport
        vp.zoomTo(vp.getZoom() * factor)
        vp.applyConstraints()
      },
      flyTo: (x: number, y: number, zoom?: number) => {
        if (!osdNs) return
        let bestX = x
        if (wrapHorizontal) {
          const curCenter = viewer.viewport.getCenter(true)
          const curBase = Math.floor(curCenter.x)
          const candidates = [curBase - 1 + x, curBase + x, curBase + 1 + x]
          let bestDist = Infinity
          for (const candidate of candidates) {
            const d = Math.abs(candidate - curCenter.x)
            if (d < bestDist) {
              bestDist = d
              bestX = candidate
            }
          }
        }
        const clampedY = Math.min(activeImageAspect, Math.max(0, y))
        viewer.viewport.panTo(new osdNs.Point(bestX, clampedY), false)
        if (zoom !== undefined) {
          viewer.viewport.zoomTo(zoom)
        }
        viewer.viewport.applyConstraints()
      },
      resetHome: () => {
        viewer.viewport.goHome(false)
      },
      pointToPixel: (x: number, y: number) => resolveClosestWrappedPoint(x, y),
      focusTag: (
        tag: FanTag,
        source?: 'user_click' | 'auto_featured' | 'deep_link' | 'search' | 'browse'
      ) => focusTag(tag, source)
    })

    viewer.addHandler('open', () => {
      syncBounds(imageWidth, activeImageAspect)
      viewer.viewport.goHome(true)
      updateProjections()
    })

    viewer.addHandler('resize', () => {
      syncBounds(imageWidth, activeImageAspect)
      updateProjections()
    })

    viewer.addHandler('canvas-drag', () => {
      hasUserInteracted = true
      lastInteractionType = 'drag'
    })
    viewer.addHandler('canvas-scroll', () => {
      hasUserInteracted = true
      lastInteractionType = 'scroll_zoom'
    })
    viewer.addHandler('canvas-pinch', () => {
      hasUserInteracted = true
      lastInteractionType = 'pinch_zoom'
    })
    viewer.addHandler('canvas-double-click', () => {
      hasUserInteracted = true
      lastInteractionType = 'double_click_zoom'
    })

    viewer.addHandler('pan', () => {
      updateProjections()
      scheduleExploreTelemetry()
    })
    viewer.addHandler('zoom', () => {
      updateProjections()
      scheduleExploreTelemetry()
    })
    viewer.addHandler('animation', updateProjections)
    viewer.addHandler('update-viewport', updateProjections)

    viewer.addHandler('canvas-click', (event: OpenSeadragon.CanvasClickEvent) => {
      if (!event.quick) return

      const rawTarget = event.originalEvent?.target as HTMLElement | null | undefined
      if (rawTarget && rawTarget.closest('[data-megafoto-overlay]')) {
        return
      }

      if (activeTag.value && !isPlacementMode.value) {
        setActiveTag(null)
        return
      }

      const existingOwn = tags.value.find((t) => t.is_owner)
      if (existingOwn) {
        setPlacementMode(false)
        trackEvent('tag_one_pin_limit_hit')
        focusTag(existingOwn, 'user_click')
        showNotice(resolvedTexts.value.onePinNotice)
        return
      }

      const vpPoint = viewer.viewport.pointFromPixel(event.position, true)
      const resolvedX = wrapHorizontal ? wrapUnitX(vpPoint.x) : Math.min(1, Math.max(0, vpPoint.x))
      const clampedY = Math.min(activeImageAspect, Math.max(0, vpPoint.y))

      // Evita marcações no teto/céu do estádio (fora da área das arquibancadas)
      const minCrowdY = activeImageAspect * 0.14
      const maxCrowdY = activeImageAspect * 0.96
      if (clampedY < minCrowdY || clampedY > maxCrowdY) {
        showNotice('Toque na arquibancada para marcar sua posição.')
        return
      }

      trackEvent('tag_form_open', {
        coord_x: Number(resolvedX.toFixed(3)),
        coord_y: Number(clampedY.toFixed(3)),
        zoom_level: Number(viewer.viewport.getZoom(true).toFixed(2))
      })

      setPendingPoint({
        x: resolvedX,
        y: clampedY,
        xPx: event.position.x,
        yPx: event.position.y
      })
    })
  }

  watch(
    [tags, activeTag, pendingPoint],
    () => {
      updateProjections()
    },
    { deep: false }
  )

  watch(
    () => activeMatch.value?.id,
    (newId) => {
      if (isMounted && newId && activeMatch.value) {
        void initMatchViewer(activeMatch.value)
      }
    }
  )

  onMounted(async () => {
    isMounted = true
    if (activeMatch.value) {
      await initMatchViewer(activeMatch.value)
    }
  })

  onBeforeUnmount(() => {
    isMounted = false
    destroyOsd()
  })

  return {
    projectedMarkers,
    activeMarkerPosition,
    pendingPixelPosition,
    focusTag,
    updateProjections
  }
}
