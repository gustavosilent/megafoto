<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import type { FanTag, MatchConfig } from '~/types/megafoto'

const { activeMatch, posterTag, resolvedTexts, setPosterTag } = useMegafotoState()
const { $gsap } = useNuxtApp()
const { trackEvent } = useAnalytics()

const modalEl = ref<HTMLElement | null>(null)
const posterDataUrl = ref<string | null>(null)
const isGenerating = ref(false)
const downloadedThisOpen = ref(false)
const storyBlob = ref<Blob | null>(null)
const canShareFiles = ref(false)
let buildToken = 0

onMounted(() => {
  try {
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'poster.png', { type: 'image/png' })
    canShareFiles.value =
      typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [probe] }))
  } catch {
    canShareFiles.value = false
  }
})

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function layoutWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []

  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else if (!current) {
      lines.push(word)
    } else {
      lines.push(current)
      current = word
      if (lines.length === maxLines - 1) {
        break
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current)
  }

  const consumedWords = lines.join(' ').split(/\s+/).filter(Boolean).length
  if (consumedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1] ?? ''
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd()
    }
    lines[lines.length - 1] = `${last}…`
  }

  return lines.slice(0, maxLines)
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function drawCroppedRegion(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  centerXNorm: number,
  centerYNorm: number,
  cropWidthFraction: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number
): { markerX: number; markerY: number } {
  const dstAspect = dstW / dstH
  let cropW = Math.min(srcW, Math.max(120, srcW * cropWidthFraction))
  let cropH = cropW / dstAspect
  if (cropH > srcH) {
    cropH = srcH
    cropW = cropH * dstAspect
  }

  const focusX = centerXNorm * srcW
  const focusY = centerYNorm * srcH

  const sx = Math.max(0, Math.min(srcW - cropW, focusX - cropW / 2))
  const sy = Math.max(0, Math.min(srcH - cropH, focusY - cropH / 2))

  ctx.drawImage(source, sx, sy, cropW, cropH, dstX, dstY, dstW, dstH)

  return {
    markerX: dstX + ((focusX - sx) / cropW) * dstW,
    markerY: dstY + ((focusY - sy) / cropH) * dstH
  }
}

async function renderTilesRegion(
  ctx: CanvasRenderingContext2D,
  match: Pick<MatchConfig, 'imageWidth' | 'imageHeight' | 'tileSize' | 'tilesBaseUrl' | 'wrapHorizontal'>,
  centerXNorm: number,
  centerYNorm: number,
  cropWidthFraction: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number
): Promise<{ rendered: boolean; markerX: number; markerY: number }> {
  const { imageWidth, imageHeight, tileSize, tilesBaseUrl, wrapHorizontal } = match
  const maxZoom = Math.max(0, Math.ceil(Math.log2(Math.max(imageWidth, imageHeight) / tileSize)))
  const baseCropW = Math.min(imageWidth, Math.max(tileSize, imageWidth * cropWidthFraction))
  const desiredZ = maxZoom - Math.floor(Math.log2(Math.max(1, baseCropW / dstW)))
  const z = Math.min(maxZoom, Math.max(0, desiredZ))

  const scale = 1 / 2 ** (maxZoom - z)
  const levelW = Math.max(1, Math.floor(imageWidth * scale))
  const levelH = Math.max(1, Math.floor(imageHeight * scale))
  const cols = Math.max(1, Math.ceil(levelW / tileSize))
  const rows = Math.max(1, Math.ceil(levelH / tileSize))

  const dstAspect = dstW / dstH
  let cropW = Math.min(levelW, Math.max(120, levelW * cropWidthFraction))
  let cropH = cropW / dstAspect
  if (cropH > levelH) {
    cropH = levelH
    cropW = cropH * dstAspect
  }

  const focusX = centerXNorm * levelW
  const focusY = centerYNorm * levelH
  const startX = wrapHorizontal
    ? focusX - cropW / 2
    : Math.max(0, Math.min(levelW - cropW, focusX - cropW / 2))
  const startY = Math.max(0, Math.min(levelH - cropH, focusY - cropH / 2))

  const minTx = Math.floor(startX / tileSize)
  const maxTx = Math.floor((startX + cropW) / tileSize)
  const minTy = Math.max(0, Math.floor(startY / tileSize))
  const maxTy = Math.min(rows - 1, Math.floor((startY + cropH) / tileSize))

  const baseUrl = tilesBaseUrl.replace(/\/+$/, '')
  const tileJobs: Array<Promise<{ tx: number; ty: number; img: HTMLImageElement | null }>> = []

  for (let tx = minTx; tx <= maxTx; tx++) {
    if (!wrapHorizontal && (tx < 0 || tx >= cols)) continue
    const wrappedTx = wrapHorizontal ? ((tx % cols) + cols) % cols : tx
    for (let ty = minTy; ty <= maxTy; ty++) {
      const url = `${baseUrl}/${z}/${wrappedTx}/${ty}.jpg`
      tileJobs.push(loadImage(url).then((img) => ({ tx, ty, img })))
    }
  }

  const loaded = await Promise.all(tileJobs)
  const validCount = loaded.filter((entry) => Boolean(entry.img)).length
  if (validCount === 0) {
    return { rendered: false, markerX: dstX + dstW / 2, markerY: dstY + dstH / 2 }
  }

  const scaleX = dstW / cropW
  const scaleY = dstH / cropH

  ctx.save()
  ctx.beginPath()
  ctx.rect(dstX, dstY, dstW, dstH)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  for (const { tx, ty, img } of loaded) {
    if (!img) continue
    const dx = dstX + (tx * tileSize - startX) * scaleX
    const dy = dstY + (ty * tileSize - startY) * scaleY
    const dw = img.naturalWidth * scaleX
    const dh = img.naturalHeight * scaleY
    ctx.drawImage(img, dx, dy, dw + 0.5, dh + 0.5)
  }
  ctx.restore()

  return {
    rendered: true,
    markerX: dstX + ((focusX - startX) / cropW) * dstW,
    markerY: dstY + ((focusY - startY) / cropH) * dstH
  }
}

function drawTargetRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.stroke()

  const tick = 9
  ctx.beginPath()
  ctx.moveTo(cx, cy - radius - tick)
  ctx.lineTo(cx, cy - radius + 3)
  ctx.moveTo(cx, cy + radius - 3)
  ctx.lineTo(cx, cy + radius + tick)
  ctx.moveTo(cx - radius - tick, cy)
  ctx.lineTo(cx - radius + 3, cy)
  ctx.moveTo(cx + radius - 3, cy)
  ctx.lineTo(cx + radius + tick, cy)
  ctx.stroke()

  ctx.shadowColor = 'rgba(0, 159, 227, 0.95)'
  ctx.shadowBlur = 16
  ctx.fillStyle = '#33C6FF'
  ctx.beginPath()
  ctx.arc(cx, cy, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawBroadcastScoreboard(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  topY = 58
): void {
  const texts = resolvedTexts.value
  const boxH = 86
  const scoreW = 420
  const clockW = 132
  const gap = 12
  const totalW = scoreW + gap + clockW
  const startX = (canvasWidth - totalW) / 2

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 10
  drawRoundedRectPath(ctx, startX, topY, scoreW, boxH, 14)
  ctx.fillStyle = 'rgba(22, 24, 28, 0.88)'
  ctx.fill()
  ctx.restore()

  ctx.save()
  drawRoundedRectPath(ctx, startX, topY, scoreW, boxH, 14)
  ctx.clip()

  const barH = 5
  const barY = topY + boxH - barH
  ctx.fillStyle = '#009FE3'
  ctx.beginPath()
  ctx.moveTo(startX, barY)
  ctx.lineTo(startX + scoreW * 0.52, barY)
  ctx.lineTo(startX + scoreW * 0.52 - 9, barY + barH)
  ctx.lineTo(startX, barY + barH)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
  ctx.beginPath()
  ctx.moveTo(startX + scoreW * 0.54 + 9, barY)
  ctx.lineTo(startX + scoreW, barY)
  ctx.lineTo(startX + scoreW, barY + barH)
  ctx.lineTo(startX + scoreW * 0.54, barY + barH)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  drawRoundedRectPath(ctx, startX, topY, scoreW, boxH, 14)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.save()
  ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
  ctx.textBaseline = 'middle'
  const midY = topY + boxH / 2 - 2
  const parts = [
    { text: texts.homeTeam, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: `  ${texts.homeScore}  `, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: '×', font: '400 32px "Inter", sans-serif', color: 'rgba(255,255,255,0.5)' },
    { text: `  ${texts.awayScore}  `, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: texts.awayTeam, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' }
  ]
  const widths = parts.map((p) => {
    ctx.font = p.font
    return ctx.measureText(p.text).width
  })
  const textTotalW = widths.reduce((sum, w) => sum + w, 0)
  let cx = startX + (scoreW - textTotalW) / 2
  parts.forEach((p, idx) => {
    ctx.font = p.font
    ctx.fillStyle = p.color
    ctx.fillText(p.text, cx, midY)
    cx += widths[idx] ?? 0
  })
  ctx.restore()

  const clockX = startX + scoreW + gap
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 10
  drawRoundedRectPath(ctx, clockX, topY, clockW, boxH, 14)
  ctx.fillStyle = 'rgba(22, 24, 28, 0.88)'
  ctx.fill()
  ctx.restore()

  drawRoundedRectPath(ctx, clockX, topY, clockW, boxH, 14)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.save()
  ctx.font = '500 26px "IBM Plex Mono", monospace'
  ctx.fillStyle = 'rgba(248, 249, 250, 0.78)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`[ ${texts.matchMinute} ]`, clockX + clockW / 2, topY + boxH / 2)
  ctx.restore()
}

type PosterFormat = 'feed' | 'story'

const POSTER_SIZE: Record<PosterFormat, { width: number; height: number; topShift: number; bottomShift: number }> = {
  feed: { width: 1080, height: 1350, topShift: 0, bottomShift: 0 },
  // 9:16 with room for Instagram Stories UI (profile header on top, reply bar at the bottom)
  story: { width: 1080, height: 1920, topShift: 170, bottomShift: 200 }
}

async function renderPoster(
  tag: FanTag,
  format: PosterFormat
): Promise<{ canvas: HTMLCanvasElement; sponsorCount: number } | null> {
  if (!import.meta.client) return null

  {
    if (document.fonts?.ready) {
      await document.fonts.ready
    }

    const match = activeMatch.value
    const texts = resolvedTexts.value
    const { width, height, topShift, bottomShift } = POSTER_SIZE[format]
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.fillStyle = '#050505'
    ctx.fillRect(0, 0, width, height)

    const imageAspect =
      match && match.imageWidth > 0 ? match.imageHeight / match.imageWidth : 0.4
    const centerXNorm = Math.min(1, Math.max(0, tag.x))
    const centerYNorm = Math.min(1, Math.max(0, tag.y / imageAspect))

    let bgMarker = { markerX: width * 0.34, markerY: height * 0.42 }
    let previewImg: HTMLImageElement | null = null

    if (match) {
      const tileBg = await renderTilesRegion(
        ctx,
        match,
        centerXNorm,
        centerYNorm,
        0.48,
        0,
        0,
        width,
        height
      )
      if (tileBg.rendered) {
        bgMarker = { markerX: tileBg.markerX, markerY: tileBg.markerY }
      } else if (match.previewImageUrl) {
        previewImg = await loadImage(match.previewImageUrl)
        if (previewImg && previewImg.naturalWidth > 0) {
          bgMarker = drawCroppedRegion(
            ctx,
            previewImg,
            previewImg.naturalWidth,
            previewImg.naturalHeight,
            centerXNorm,
            centerYNorm,
            0.48,
            0,
            0,
            width,
            height
          )
        }
      }
    }

    if (!previewImg && bgMarker.markerX === width * 0.34) {
      const osdCanvas = getGigapixelBridge()?.getCanvas()
      if (osdCanvas && osdCanvas.width > 0 && osdCanvas.height > 0) {
        bgMarker = drawCroppedRegion(
          ctx,
          osdCanvas,
          osdCanvas.width,
          osdCanvas.height,
          0.5,
          0.5,
          0.72,
          0,
          0,
          width,
          height
        )
      }
    }

    const topGrad = ctx.createLinearGradient(0, 0, 0, 290 + topShift)
    topGrad.addColorStop(0, 'rgba(5, 5, 5, 0.88)')
    topGrad.addColorStop(1, 'rgba(5, 5, 5, 0)')
    ctx.fillStyle = topGrad
    ctx.fillRect(0, 0, width, 290 + topShift)

    const bottomStart = height - 730
    const bottomGrad = ctx.createLinearGradient(0, bottomStart, 0, height)
    bottomGrad.addColorStop(0, 'rgba(5, 5, 5, 0)')
    bottomGrad.addColorStop(0.36, 'rgba(5, 5, 5, 0.78)')
    bottomGrad.addColorStop(0.72, 'rgba(5, 5, 5, 0.94)')
    bottomGrad.addColorStop(1, 'rgba(5, 5, 5, 0.99)')
    ctx.fillStyle = bottomGrad
    ctx.fillRect(0, bottomStart, width, height - bottomStart)

    drawBroadcastScoreboard(ctx, width, 58 + topShift)

    if (match) {
      const pipSize = 328
      const pipX = width - 64 - pipSize
      const pipY = 216 + topShift

      const markerInsidePip =
        bgMarker.markerX >= pipX - 24 &&
        bgMarker.markerX <= pipX + pipSize + 24 &&
        bgMarker.markerY >= pipY - 24 &&
        bgMarker.markerY <= pipY + pipSize + 24

      if (!markerInsidePip && bgMarker.markerY > 175 + topShift && bgMarker.markerY < height - 590) {
        ctx.save()
        ctx.strokeStyle = 'rgba(0, 159, 227, 0.65)'
        ctx.lineWidth = 2
        ctx.setLineDash([6, 6])
        ctx.beginPath()
        ctx.moveTo(bgMarker.markerX, bgMarker.markerY)
        ctx.lineTo(pipX, pipY + pipSize * 0.5)
        ctx.stroke()
        ctx.restore()
        drawTargetRing(ctx, bgMarker.markerX, bgMarker.markerY, 18)
      }

      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)'
      ctx.shadowBlur = 34
      ctx.shadowOffsetY = 14
      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.fillStyle = '#0B0D10'
      ctx.fill()
      ctx.restore()

      ctx.save()
      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.clip()

      let pipFocus = await renderTilesRegion(
        ctx,
        match,
        centerXNorm,
        centerYNorm,
        0.045,
        pipX,
        pipY,
        pipSize,
        pipSize
      )

      if (!pipFocus.rendered && previewImg && previewImg.naturalWidth > 0) {
        const res = drawCroppedRegion(
          ctx,
          previewImg,
          previewImg.naturalWidth,
          previewImg.naturalHeight,
          centerXNorm,
          centerYNorm,
          0.045,
          pipX,
          pipY,
          pipSize,
          pipSize
        )
        pipFocus = { rendered: true, markerX: res.markerX, markerY: res.markerY }
      }

      const pipGrad = ctx.createLinearGradient(0, pipY + pipSize - 82, 0, pipY + pipSize)
      pipGrad.addColorStop(0, 'rgba(5, 5, 5, 0)')
      pipGrad.addColorStop(1, 'rgba(5, 5, 5, 0.88)')
      ctx.fillStyle = pipGrad
      ctx.fillRect(pipX, pipY + pipSize - 82, pipSize, 82)

      ctx.save()
      ctx.strokeStyle = 'rgba(0, 159, 227, 0.85)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(pipFocus.markerX, pipFocus.markerY, 44, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      ctx.font = '600 16px "IBM Plex Mono", monospace'
      ctx.fillStyle = '#009FE3'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      ctx.fillText(`● ${texts.posterZoomLabel.toUpperCase()}`, pipX + 18, pipY + pipSize - 16)
      ctx.restore()

      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    const activeSponsorDefs = [texts.sponsor1, texts.sponsor2].filter(
      (s) => Boolean(s && (s.image.trim() || s.text.trim()))
    )
    const sponsorAssets = await Promise.all(
      activeSponsorDefs.map(async (s) => ({
        text: s.text.trim(),
        img: s.image.trim() ? await loadImage(s.image.trim()) : null
      }))
    )
    const renderedSponsors = sponsorAssets.filter(
      (entry) => Boolean((entry.img && entry.img.naturalWidth > 0) || entry.text)
    )
    const hasSponsors = renderedSponsors.length > 0

    const padX = 68
    const contentW = width - padX * 2
    const footerLineY = (hasSponsors ? height - 164 : height - 106) - bottomShift

    ctx.font = 'italic 400 34px "Inter", sans-serif'
    const commentLines = layoutWrappedLines(ctx, `“${tag.comment}”`, contentW, 3)
    const commentLineH = 46
    const commentBlockH = commentLines.length * commentLineH

    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
    ctx.font = '800 84px "Archivo", sans-serif'
    const nameLines = layoutWrappedLines(ctx, tag.name.toUpperCase(), contentW, 2)
    const nameLineH = 82
    const nameBlockH = nameLines.length * nameLineH

    const sectorH = 30
    const gapSectorToName = 16
    const gapNameToComment = 24
    const gapCommentToFooter = hasSponsors ? 34 : 44

    const commentTopY = footerLineY - gapCommentToFooter - commentBlockH
    const nameTopY = commentTopY - gapNameToComment - nameBlockH
    const sectorTopY = nameTopY - gapSectorToName - sectorH

    ctx.save()
    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#009FE3'
    ctx.font = '700 28px "Archivo", sans-serif'
    ctx.fillText(tag.sector.toUpperCase(), padX, sectorTopY)

    ctx.fillStyle = '#F8F9FA'
    ctx.font = '800 84px "Archivo", sans-serif'
    nameLines.forEach((line, i) => {
      ctx.fillText(line, padX, nameTopY + i * nameLineH)
    })

    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'normal'
    ctx.fillStyle = 'rgba(248, 249, 250, 0.86)'
    ctx.font = 'italic 400 34px "Inter", sans-serif'
    commentLines.forEach((line, i) => {
      ctx.fillText(line, padX, commentTopY + i * commentLineH)
    })
    ctx.restore()

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(padX, footerLineY)
    ctx.lineTo(width - padX, footerLineY)
    ctx.stroke()

    ctx.save()
    ctx.textBaseline = 'top'
    ctx.font = '600 20px "IBM Plex Mono", monospace'
    ctx.fillStyle = '#F8F9FA'
    ctx.textAlign = 'left'
    ctx.fillText(texts.posterBrand.toUpperCase(), padX, footerLineY + (hasSponsors ? 18 : 24))

    ctx.fillStyle = 'rgba(248, 249, 250, 0.55)'
    ctx.textAlign = 'right'
    ctx.fillText(texts.posterVenue.toUpperCase(), width - padX, footerLineY + (hasSponsors ? 18 : 24))
    ctx.restore()

    if (hasSponsors) {
      const barY = footerLineY + 60
      const barH = 68
      const barInnerPadX = 28
      const barCenterY = barY + barH / 2

      ctx.save()
      drawRoundedRectPath(ctx, padX, barY, contentW, barH, 12)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
      ctx.lineWidth = 1
      ctx.stroke()

      const maxLogoH = 42
      const maxLogoW = renderedSponsors.length === 1 ? 280 : 200
      const logoTextGap = 12
      const separatorGap = 52
      const maxTextW = renderedSponsors.length === 1 ? 520 : 210

      ctx.font = '500 18px "IBM Plex Mono", monospace'
      const measuredItems = renderedSponsors.map((entry) => {
        let drawW = 0
        let drawH = 0
        if (entry.img && entry.img.naturalWidth > 0 && entry.img.naturalHeight > 0) {
          const ratio = Math.min(maxLogoW / entry.img.naturalWidth, maxLogoH / entry.img.naturalHeight)
          drawW = entry.img.naturalWidth * ratio
          drawH = entry.img.naturalHeight * ratio
        }
        let label = entry.text ? entry.text.toUpperCase() : ''
        if (label && ctx.measureText(label).width > maxTextW) {
          while (label.length > 3 && ctx.measureText(`${label}…`).width > maxTextW) {
            label = label.slice(0, -1).trimEnd()
          }
          label = `${label}…`
        }
        const labelW = label ? ctx.measureText(label).width : 0
        const itemW = drawW + (drawW > 0 && labelW > 0 ? logoTextGap : 0) + labelW
        return { img: entry.img, drawW, drawH, label, labelW, itemW }
      })

      const totalItemsW =
        measuredItems.reduce((sum, item) => sum + item.itemW, 0) +
        (measuredItems.length > 1 ? separatorGap : 0)
      const usableW = contentW - barInnerPadX * 2
      let cursorX = padX + barInnerPadX + Math.max(0, (usableW - totalItemsW) / 2)

      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.fillStyle = 'rgba(248, 249, 250, 0.82)'

      measuredItems.forEach((item, idx) => {
        if (idx > 0) {
          const divX = cursorX + separatorGap / 2
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(divX, barCenterY - 14)
          ctx.lineTo(divX, barCenterY + 14)
          ctx.stroke()
          cursorX += separatorGap
        }

        if (item.img && item.drawW > 0 && item.drawH > 0) {
          ctx.drawImage(
            item.img,
            cursorX,
            barCenterY - item.drawH / 2,
            item.drawW,
            item.drawH
          )
          cursorX += item.drawW + (item.labelW > 0 ? logoTextGap : 0)
        }

        if (item.label) {
          ctx.fillText(item.label, cursorX, barCenterY + 1)
          cursorX += item.labelW
        }
      })
      ctx.restore()
    }

    return { canvas, sponsorCount: renderedSponsors.length }
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'))
}

async function buildPoster(tag: FanTag): Promise<void> {
  if (!import.meta.client) return
  const token = ++buildToken
  const startedAt = performance.now()
  isGenerating.value = true
  posterDataUrl.value = null
  storyBlob.value = null

  try {
    const feed = await renderPoster(tag, 'feed')
    if (token !== buildToken || !feed) return
    posterDataUrl.value = feed.canvas.toDataURL('image/png')
    trackEvent('poster_ready', {
      generation_ms: Math.round(performance.now() - startedAt),
      has_sponsors: feed.sponsorCount > 0,
      sponsor_count: feed.sponsorCount
    })
  } finally {
    if (token === buildToken) isGenerating.value = false
  }

  // Story (9:16) variant for native sharing; rendered after the preview, sequentially.
  if (!canShareFiles.value) return
  try {
    const story = await renderPoster(tag, 'story')
    if (token !== buildToken || !story) return
    const blob = await canvasToBlob(story.canvas)
    if (token === buildToken) storyBlob.value = blob
  } catch {
    // Share stays disabled; download remains available.
  }
}

watch(
  posterTag,
  async (tag) => {
    if (!tag) {
      buildToken++
      posterDataUrl.value = null
      storyBlob.value = null
      downloadedThisOpen.value = false
      return
    }
    downloadedThisOpen.value = false
    await nextTick()
    if (modalEl.value && $gsap) {
      $gsap.fromTo(
        modalEl.value,
        { opacity: 0, scale: 0.95, y: 16 },
        { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'power3.out' }
      )
    }
    await buildPoster(tag)
  }
)

function posterFileName(): string {
  const matchSlug = activeMatch.value?.slug || 'megafoto'
  const userSlug = (posterTag.value?.name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return `${matchSlug}-${userSlug || 'torcedor'}.png`
}

function downloadPoster(): void {
  if (!posterDataUrl.value || !posterTag.value || !import.meta.client) return
  downloadedThisOpen.value = true
  trackEvent('poster_download', {
    tag_sector: posterTag.value.sector,
    is_owner: Boolean(posterTag.value.is_owner)
  })
  const link = document.createElement('a')
  link.href = posterDataUrl.value
  link.download = posterFileName()
  link.click()
}

async function sharePoster(): Promise<void> {
  const tag = posterTag.value
  const blob = storyBlob.value
  if (!tag || !blob || !import.meta.client) return
  const base = { tag_sector: tag.sector, is_owner: Boolean(tag.is_owner), method: 'native_share' }
  try {
    const file = new File([blob], posterFileName(), { type: 'image/png' })
    await navigator.share({
      files: [file],
      title: resolvedTexts.value.posterBrand,
      text: `${resolvedTexts.value.posterBrand} ${location.href}`
    })
    downloadedThisOpen.value = true
    trackEvent('poster_share', { ...base, outcome: 'shared' })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      trackEvent('poster_share', { ...base, outcome: 'cancelled' })
      return
    }
    trackEvent('poster_share', { ...base, outcome: 'fallback_download' })
    downloadPoster()
  }
}

function onPrimaryAction(): void {
  if (canShareFiles.value) {
    void sharePoster()
  } else {
    downloadPoster()
  }
}

function closePoster(): void {
  if (posterTag.value) {
    trackEvent('poster_close', {
      downloaded: downloadedThisOpen.value
    })
  }
  setPosterTag(null)
}
</script>

<template>
  <div
    v-if="posterTag"
    class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    @click="closePoster"
  >
    <section
      ref="modalEl"
      class="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-[rgba(22,24,28,0.92)] p-4 font-ui shadow-2xl backdrop-blur-2xl sm:p-5"
      @click.stop
    >
      <div class="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <div class="min-w-0">
          <p class="font-mono text-[10px] uppercase tracking-widest text-[#009FE3]">
            {{ resolvedTexts.posterBrand }} • POSTER
          </p>
          <h3 class="truncate font-condensed text-2xl font-extrabold uppercase leading-tight text-white">
            {{ posterTag.name }}
          </h3>
        </div>
        <button
          type="button"
          aria-label="Fechar pôster"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/15 hover:text-white"
          @click="closePoster"
        >
          ×
        </button>
      </div>

      <div class="overflow-hidden rounded-xl border border-white/15 bg-black/70">
        <div
          v-if="isGenerating"
          class="flex aspect-[4/5] w-full items-center justify-center font-mono text-xs uppercase tracking-widest text-white/60"
        >
          GERANDO POSTER...
        </div>
        <img
          v-else-if="posterDataUrl"
          :src="posterDataUrl"
          :alt="`Poster ${resolvedTexts.posterBrand} de ${posterTag.name}`"
          class="mx-auto block max-h-[60dvh] w-auto object-contain"
        />
      </div>

      <div class="mt-4 flex gap-3">
        <button
          type="button"
          :disabled="!posterDataUrl || (canShareFiles && !storyBlob)"
          class="flex-1 rounded-lg bg-[#009FE3] py-3 font-condensed text-base font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
          @click="onPrimaryAction"
        >
          {{
            canShareFiles
              ? storyBlob
                ? resolvedTexts.posterShareLabel
                : 'GERANDO...'
              : resolvedTexts.posterDownloadLabel
          }}
        </button>
        <button
          v-if="canShareFiles"
          type="button"
          :disabled="!posterDataUrl"
          class="rounded-lg border border-white/15 bg-white/5 px-4 py-3 font-mono text-[11px] uppercase text-white/80 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50"
          @click="downloadPoster"
        >
          BAIXAR
        </button>
        <button
          type="button"
          class="rounded-lg border border-white/15 bg-white/5 px-4 py-3 font-mono text-[11px] uppercase text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          @click="closePoster"
        >
          FECHAR
        </button>
      </div>
    </section>
  </div>
</template>
