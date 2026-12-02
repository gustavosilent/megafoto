import type OpenSeadragon from 'openseadragon'
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { registerGigapixelBridge, useMegafotoState } from './useMegafotoState'
import type { FanTag, GigapixelConfig, ProjectedMarker } from '~/types/megafoto'

function wrapUnitX(val: number): number {
  const wrapped = ((val % 1) + 1) % 1
  return wrapped === 1 ? 0 : wrapped
}

export function useGigapixel(containerRef: Ref<HTMLElement | null>) {
  const runtimeConfig = useRuntimeConfig()
  const megafotoCfg = runtimeConfig.public.megafoto as unknown as GigapixelConfig

  const imageWidth = megafotoCfg.imageWidth || 16384
  const imageHeight = megafotoCfg.imageHeight || 6256
  const tileSize = megafotoCfg.tileSize || 256
  const tilesBaseUrl = (megafotoCfg.tilesBaseUrl || '/tiles').replace(/\/$/, '')
  const imageAspect = imageHeight / imageWidth

  const xyzMaxZoom = Math.max(0, Math.ceil(Math.log2(Math.max(imageWidth, imageHeight) / tileSize)))
  const osdMaxLevel = Math.max(0, Math.ceil(Math.log2(Math.max(imageWidth, imageHeight))))
  const osdMinLevel = Math.max(0, osdMaxLevel - xyzMaxZoom)

  const projectedMarkers = ref<ProjectedMarker[]>([])
  const activeMarkerPosition = ref<{ xPx: number; yPx: number } | null>(null)
  const pendingPixelPosition = ref<{ xPx: number; yPx: number } | null>(null)

  const {
    tags,
    activeTag,
    pendingPoint,
    setActiveTag,
    setPendingPoint,
    setCurrentZoom,
    setViewCenter,
    showNotice
  } = useMegafotoState()

  let osdViewer: OpenSeadragon.Viewer | null = null
  let osdNs: typeof OpenSeadragon | null = null

  function syncBounds(): void {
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
    const curCenter = osdViewer.viewport.getCenter(true)
    const curBase = Math.floor(curCenter.x)
    const candidates = [curBase - 1 + x, curBase + x, curBase + 1 + x]
    let bestX = candidates[1] ?? x
    let bestDist = Infinity
    for (const candidate of candidates) {
      const dist = Math.abs(candidate - curCenter.x)
      if (dist < bestDist) {
        bestDist = dist
        bestX = candidate
      }
    }
    const px = osdViewer.viewport.pixelFromPoint(new osdNs.Point(bestX, y), true)
    return { xPx: px.x, yPx: px.y }
  }

  function updateProjections(): void {
    if (!osdViewer || !osdNs || !osdViewer.world.getItemCount()) return

    setCurrentZoom(osdViewer.viewport.getZoom(true))
    const center = osdViewer.viewport.getCenter(true)
    setViewCenter(wrapUnitX(center.x), center.y)

    const bounds = osdViewer.viewport.getBoundsNoRotate(true)
    const minX = bounds.x - 0.05
    const maxX = bounds.x + bounds.width + 0.05
    const nextMarkers: ProjectedMarker[] = []

    for (const tag of tags.value) {
      if (tag.y < bounds.y - 0.08 || tag.y > bounds.y + bounds.height + 0.08) continue
      const startWrap = Math.ceil(minX - tag.x)
      const endWrap = Math.floor(maxX - tag.x)

      for (let k = startWrap; k <= endWrap; k++) {
        const virtualX = tag.x + k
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

  function focusTag(tag: FanTag): void {
    setActiveTag(tag)
    if (!osdViewer || !osdNs) return
    const curCenter = osdViewer.viewport.getCenter(true)
    const curBase = Math.floor(curCenter.x)
    const candidates = [curBase - 1 + tag.x, curBase + tag.x, curBase + 1 + tag.x]
    let bestX = candidates[1] ?? tag.x
    let bestDist = Infinity
    for (const candidate of candidates) {
      const d = Math.abs(candidate - curCenter.x)
      if (d < bestDist) {
        bestDist = d
        bestX = candidate
      }
    }
    const targetY = Math.min(imageAspect, Math.max(0, tag.y))
    osdViewer.viewport.panTo(new osdNs.Point(bestX, targetY), false)
    if (osdViewer.viewport.getZoom(true) < 2.2) {
      osdViewer.viewport.zoomTo(2.4, new osdNs.Point(bestX, targetY), false)
    }
    osdViewer.viewport.applyConstraints()
    updateProjections()
  }

  watch(
    [tags, activeTag, pendingPoint],
    () => {
      updateProjections()
    },
    { deep: false }
  )

  onMounted(async () => {
    if (!import.meta.client || !containerRef.value) return

    const imported = await import('openseadragon')
    const OSD = ((imported as unknown as { default?: typeof OpenSeadragon }).default ??
      imported) as unknown as typeof OpenSeadragon
    osdNs = OSD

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
      const wrappedX = ((x % cols) + cols) % cols
      const clampedY = Math.min(rows - 1, Math.max(0, y))
      return `${tilesBaseUrl}/${z}/${wrappedX}/${clampedY}.jpg`
    }

    const viewer = OSD({
      element: containerRef.value,
      tileSources: [tileSource],
      drawer: 'canvas',
      crossOriginPolicy: 'Anonymous',
      springStiffness: 15,
      animationTime: 0.4,
      zoomPerScroll: 1.35,
      wrapHorizontal: true,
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
        const curCenter = viewer.viewport.getCenter(true)
        const curBase = Math.floor(curCenter.x)
        const candidates = [curBase - 1 + x, curBase + x, curBase + 1 + x]
        let bestX = candidates[1] ?? x
        let bestDist = Infinity
        for (const candidate of candidates) {
          const d = Math.abs(candidate - curCenter.x)
          if (d < bestDist) {
            bestDist = d
            bestX = candidate
          }
        }
        const clampedY = Math.min(imageAspect, Math.max(0, y))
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
      focusTag: (tag: FanTag) => focusTag(tag)
    })

    viewer.addHandler('open', () => {
      syncBounds()
      viewer.viewport.goHome(true)
      updateProjections()
    })

    viewer.addHandler('resize', () => {
      syncBounds()
      updateProjections()
    })

    viewer.addHandler('pan', updateProjections)
    viewer.addHandler('zoom', updateProjections)
    viewer.addHandler('animation', updateProjections)
    viewer.addHandler('update-viewport', updateProjections)

    viewer.addHandler('canvas-click', (event: OpenSeadragon.CanvasClickEvent) => {
      if (!event.quick) return

      const rawTarget = event.originalEvent?.target as HTMLElement | null | undefined
      if (rawTarget && rawTarget.closest('[data-megafoto-overlay]')) {
        return
      }

      if (activeTag.value) {
        setActiveTag(null)
        return
      }

      const existingOwn = tags.value.find((t) => t.is_owner)
      if (existingOwn) {
        focusTag(existingOwn)
        showNotice(
          'Apenas 1 marcação por sessão. Edite ou exclua seu pin dourado para mudar de lugar.'
        )
        return
      }

      const vpPoint = viewer.viewport.pointFromPixel(event.position, true)
      const wrappedX = wrapUnitX(vpPoint.x)
      const clampedY = Math.min(imageAspect, Math.max(0, vpPoint.y))

      setPendingPoint({
        x: wrappedX,
        y: clampedY,
        xPx: event.position.x,
        yPx: event.position.y
      })
    })
  })

  onBeforeUnmount(() => {
    registerGigapixelBridge(null)
    if (osdViewer) {
      osdViewer.destroy()
      osdViewer = null
    }
  })

  return {
    projectedMarkers,
    activeMarkerPosition,
    pendingPixelPosition,
    focusTag,
    updateProjections
  }
}
