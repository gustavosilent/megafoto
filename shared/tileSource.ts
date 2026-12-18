import type OpenSeadragon from 'openseadragon'
import type { MatchConfig } from '~/types/megafoto'

export type TileConfig = Pick<MatchConfig, 'imageWidth' | 'imageHeight' | 'tileSize' | 'tilesBaseUrl' | 'wrapHorizontal'>

export function panoramaTiles(OSD: typeof OpenSeadragon, match: TileConfig) {
  const { imageWidth, imageHeight, wrapHorizontal } = match
  const tileSize = match.tileSize || 256
  const tilesBaseUrl = match.tilesBaseUrl.replace(/\/+$/, '')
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
  return tileSource
}
