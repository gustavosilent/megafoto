<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAnalytics } from '~/composables/useAnalytics'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import { buildTagShareUrl, formatDisplayDomain } from '~/shared/growth'
import { cropColumns } from '~/shared/cropTiles'
import { drawQrCodeOnCanvas } from '~/shared/qrCanvas'
import type { FanTag, MatchConfig } from '~/types/megafoto'

const { activeMatch, posterTag, resolvedTexts, setPosterTag } = useMegafotoState()
const { $gsap } = useNuxtApp()
const { trackEvent } = useAnalytics()
const runtimeConfig = useRuntimeConfig()
const metrics = useViewAnalytics()

type PosterFormat = 'feed' | 'story' | 'square' | 'preview'

const modalEl = ref<HTMLElement | null>(null)
const activeFormat = ref<PosterFormat>('feed')
const clean = ref(false)
const personalize = ref(true)
const activePreviewUrl = ref('')
const activeBlob = ref<Blob | null>(null)
const formatLabel = computed(() => {
  const size = POSTER_SIZE[activeFormat.value]
  return size.width + '×' + size.height
})
const isGenerating = ref(false)
const downloadedThisOpen = ref(false)
const canShareFiles = ref(false)
const copiedLink = ref(false)
const manualCopy = ref(false)
const subscriberContact = ref('')
const isSubscribing = ref(false)
const subscriberStatus = ref<'idle' | 'saved' | 'error'>('idle')
const subscriberMessage = ref('')
let buildToken = 0
let copiedTimer: ReturnType<typeof setTimeout> | null = null

const shareBaseUrl = computed(() => {
  const configured = String(runtimeConfig.public.siteUrl || '').replace(/\/+$/, '')
  if (configured) return configured
  if (import.meta.client) return window.location.origin
  return ''
})

const tagDeepLink = computed(() => {
  if (!posterTag.value) return shareBaseUrl.value
  return buildTagShareUrl(
    shareBaseUrl.value || (import.meta.client ? window.location.origin : ''),
    activeMatch.value?.slug,
    activeMatch.value?.isFeatured,
    posterTag.value.id
  )
})

const shareCaption = computed(() => {
  const tag = posterTag.value
  const texts = resolvedTexts.value
  if (!tag) return texts.posterBrand
  return `${texts.homeTeam} ${texts.homeScore} × ${texts.awayScore} ${texts.awayTeam} · ${texts.posterBrand} ${tagDeepLink.value}`
})

onMounted(() => {
  try {
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'poster.png', { type: 'image/png' })
    canShareFiles.value =
      typeof navigator.share === 'function' && Boolean(navigator.canShare?.({ files: [probe] }))
  } catch {
    canShareFiles.value = false
  }
  if (window.innerWidth < 640 || canShareFiles.value) {
    activeFormat.value = 'story'
  }
  try {
    if (localStorage.getItem('megafoto_subscribed') === '1') {
      subscriberStatus.value = 'saved'
      subscriberMessage.value = 'Você será avisado quando sair a próxima foto do GREMIO360!'
    }
  } catch {
    // ignore storage errors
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

  const columns = cropColumns(startX, cropW, levelW, tileSize)
  const minTy = Math.max(0, Math.floor(startY / tileSize))
  const maxTy = Math.min(rows - 1, Math.ceil((startY + cropH) / tileSize) - 1)
  const baseUrl = tilesBaseUrl.replace(/\/+$/, '')
  const jobs = columns.flatMap(column =>
    Array.from({ length: maxTy - minTy + 1 }, (_, index) => ({ column, ty: minTy + index })))
  const scaleX = dstW / cropW
  const scaleY = dstH / cropH
  let rendered = true
  ctx.save()
  ctx.beginPath()
  ctx.rect(dstX, dstY, dstW, dstH)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  try {
    for (let i = 0; i < jobs.length; i += 4) {
      await Promise.all(jobs.slice(i, i + 4).map(async ({ column, ty }) => {
        const img = await loadImage(`${baseUrl}/${z}/${column.x}/${ty}.jpg`)
        if (!img) { rendered = false; return }
        const dx = dstX + (column.offset - startX) * scaleX
        const dy = dstY + (ty * tileSize - startY) * scaleY
        const w = Math.min(column.width, img.naturalWidth)
        ctx.drawImage(img, 0, 0, w, img.naturalHeight, dx, dy, w * scaleX + 0.5, img.naturalHeight * scaleY + 0.5)
      }))
    }
  } finally { ctx.restore() }

  return {
    rendered,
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

function drawPosterSplashTitle(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  centerY: number,
  rawTitle: string,
  opts?: { maxFontSize?: number; minFontSize?: number; padX?: number; showAccents?: boolean }
): void {
  const title = rawTitle.trim().toUpperCase()
  if (!title) return

  const maxFontSize = opts?.maxFontSize ?? 56
  const minFontSize = opts?.minFontSize ?? 24
  const padX = opts?.padX ?? 68
  const showAccents = opts?.showAccents !== false
  const accentReserve = showAccents ? 96 : 0
  const maxTextW = Math.max(120, canvasWidth - padX * 2 - accentReserve * 2)

  ctx.save()
  let fontSize = maxFontSize
  ctx.font = `italic 800 ${fontSize}px "Barlow Condensed", "Archivo", sans-serif`
  while (fontSize > minFontSize && ctx.measureText(title).width > maxTextW) {
    fontSize -= 2
    ctx.font = `italic 800 ${fontSize}px "Barlow Condensed", "Archivo", sans-serif`
  }

  const textW = Math.min(ctx.measureText(title).width, canvasWidth - padX * 2)
  const centerX = canvasWidth / 2

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
  ctx.shadowBlur = 20
  ctx.shadowOffsetY = 5
  ctx.fillStyle = '#F8F9FA'
  ctx.fillText(title, centerX, centerY, canvasWidth - padX * 2)

  if (showAccents && textW + 140 <= canvasWidth - padX * 2) {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    const lineH = 4
    const slant = 7
    const celesteLen = 46
    const whiteLen = 16
    const innerGap = 20
    const pairGap = 8
    const yTop = centerY - lineH / 2

    // Left accent bars (white + celeste, slanted toward center)
    const leftEdge = centerX - textW / 2 - innerGap
    ctx.fillStyle = '#009FE3'
    ctx.beginPath()
    ctx.moveTo(leftEdge - celesteLen + slant, yTop)
    ctx.lineTo(leftEdge + slant, yTop)
    ctx.lineTo(leftEdge, yTop + lineH)
    ctx.lineTo(leftEdge - celesteLen, yTop + lineH)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)'
    const lWhiteRight = leftEdge - celesteLen - pairGap
    ctx.beginPath()
    ctx.moveTo(lWhiteRight - whiteLen + slant, yTop)
    ctx.lineTo(lWhiteRight + slant, yTop)
    ctx.lineTo(lWhiteRight, yTop + lineH)
    ctx.lineTo(lWhiteRight - whiteLen, yTop + lineH)
    ctx.closePath()
    ctx.fill()

    // Right accent bars (celeste + white, slanted away from center)
    const rightEdge = centerX + textW / 2 + innerGap
    ctx.fillStyle = '#009FE3'
    ctx.beginPath()
    ctx.moveTo(rightEdge + slant, yTop)
    ctx.lineTo(rightEdge + celesteLen + slant, yTop)
    ctx.lineTo(rightEdge + celesteLen, yTop + lineH)
    ctx.lineTo(rightEdge, yTop + lineH)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)'
    const rWhiteLeft = rightEdge + celesteLen + pairGap
    ctx.beginPath()
    ctx.moveTo(rWhiteLeft + slant, yTop)
    ctx.lineTo(rWhiteLeft + whiteLen + slant, yTop)
    ctx.lineTo(rWhiteLeft + whiteLen, yTop + lineH)
    ctx.lineTo(rWhiteLeft, yTop + lineH)
    ctx.closePath()
    ctx.fill()
  }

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

const POSTER_SIZE: Record<PosterFormat, { width: number; height: number; topShift: number; bottomShift: number }> = {
  square: { width: 1080, height: 1080, topShift: 0, bottomShift: 0 },
  preview: { width: 1200, height: 630, topShift: 0, bottomShift: 0 },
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

    const titleText = (texts.splashTitle || texts.siteTitle || texts.posterBrand || '').trim()
    const date = match?.matchDate ? new Date(match.matchDate).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : ''
    if (match && (clean.value || format === 'square' || format === 'preview')) {
      const border = clean.value ? 0 : 92
      const photo = await renderTilesRegion(ctx, match, centerXNorm, centerYNorm, 0.08,
        0, border, width, height - border * 2)
      if (!photo.rendered) return null
      if (border) {
        drawPosterSplashTitle(ctx, width, 32, titleText, {
          maxFontSize: 36,
          minFontSize: 20,
          padX: 36,
          showAccents: true
        })
        ctx.save()
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#009FE3'
        ctx.font = '700 22px "Archivo", sans-serif'
        const scoreLine = [texts.homeTeam, texts.homeScore, '×', texts.awayScore, texts.awayTeam].filter(Boolean).join(' ')
        ctx.fillText(scoreLine || match.title, width / 2, 66, width - 72)
        ctx.restore()

        ctx.fillStyle = '#fff'
        ctx.font = '700 32px Archivo, sans-serif'
        ctx.fillText([texts.posterBrand, date, tag.name].filter(Boolean).join(' · '), 36, height - 33, width - 165)
        drawQrCodeOnCanvas(ctx, tagDeepLink.value, width - 100, height - 88, 84,
          { fg: '#050505', bg: '#ffffff', paddingModules: 3 })
      }
      return { canvas, sponsorCount: 0 }
    }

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

    const topGrad = ctx.createLinearGradient(0, 0, 0, 350 + topShift)
    topGrad.addColorStop(0, 'rgba(5, 5, 5, 0.9)')
    topGrad.addColorStop(0.7, 'rgba(5, 5, 5, 0.48)')
    topGrad.addColorStop(1, 'rgba(5, 5, 5, 0)')
    ctx.fillStyle = topGrad
    ctx.fillRect(0, 0, width, 350 + topShift)

    const bottomStart = height - 730
    const bottomGrad = ctx.createLinearGradient(0, bottomStart, 0, height)
    bottomGrad.addColorStop(0, 'rgba(5, 5, 5, 0)')
    bottomGrad.addColorStop(0.36, 'rgba(5, 5, 5, 0.78)')
    bottomGrad.addColorStop(0.72, 'rgba(5, 5, 5, 0.94)')
    bottomGrad.addColorStop(1, 'rgba(5, 5, 5, 0.99)')
    ctx.fillStyle = bottomGrad
    ctx.fillRect(0, bottomStart, width, height - bottomStart)

    drawPosterSplashTitle(ctx, width, 54 + topShift, titleText)
    drawBroadcastScoreboard(ctx, width, 102 + topShift)

    if (match) {
      const pipSize = 328
      const pipX = width - 64 - pipSize
      const pipY = 232 + topShift

      const markerInsidePip =
        bgMarker.markerX >= pipX - 24 &&
        bgMarker.markerX <= pipX + pipSize + 24 &&
        bgMarker.markerY >= pipY - 24 &&
        bgMarker.markerY <= pipY + pipSize + 24

      if (!markerInsidePip && bgMarker.markerY > 210 + topShift && bgMarker.markerY < height - 590) {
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

    const qrBoxSize = 114
    const qrGap = 28
    const textMaxW = contentW - qrBoxSize - qrGap

    ctx.font = 'italic 400 34px "Inter", sans-serif'
    const commentLines = tag.comment ? layoutWrappedLines(ctx, `“${tag.comment}”`, textMaxW, 3) : []
    const commentLineH = 46
    const commentBlockH = Math.max(1, commentLines.length) * commentLineH

    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
    ctx.font = '800 84px "Archivo", sans-serif'
    const nameLines = layoutWrappedLines(ctx, (tag.name || date).toUpperCase(), textMaxW, 2)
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

    // Scannable deep-link QR badge on the right side above the footer line
    const qrTargetUrl = buildTagShareUrl(
      shareBaseUrl.value || window.location.origin,
      match?.slug,
      match?.isFeatured,
      tag.id
    )
    const qrX = width - padX - qrBoxSize
    const qrY = footerLineY - gapCommentToFooter - qrBoxSize - 18
    ctx.save()
    drawRoundedRectPath(ctx, qrX - 8, qrY - 8, qrBoxSize + 16, qrBoxSize + 34, 14)
    ctx.fillStyle = 'rgba(10, 12, 16, 0.88)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    drawRoundedRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 8)
    ctx.clip()
    const qrOk = drawQrCodeOnCanvas(ctx, qrTargetUrl, qrX, qrY, qrBoxSize, {
      fg: '#050505',
      bg: '#FFFFFF',
      paddingModules: 2
    })
    ctx.restore()

    if (qrOk) {
      ctx.save()
      ctx.font = '600 13px "IBM Plex Mono", monospace'
      ctx.fillStyle = 'rgba(248, 249, 250, 0.72)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText('VER NA FOTO', qrX + qrBoxSize / 2, qrY + qrBoxSize + 6)
      ctx.restore()
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(padX, footerLineY)
    ctx.lineTo(width - padX, footerLineY)
    ctx.stroke()

    const displayDomain = formatDisplayDomain(shareBaseUrl.value || window.location.origin)
    ctx.save()
    ctx.textBaseline = 'top'
    ctx.font = '600 20px "IBM Plex Mono", monospace'
    ctx.fillStyle = '#F8F9FA'
    ctx.textAlign = 'left'
    const footerBrandText = displayDomain
      ? `${texts.posterBrand.toUpperCase()} • ${displayDomain}`
      : texts.posterBrand.toUpperCase()
    ctx.fillText(footerBrandText, padX, footerLineY + (hasSponsors ? 18 : 24))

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

function clearPoster() {
  buildToken++
  if (activePreviewUrl.value) URL.revokeObjectURL(activePreviewUrl.value)
  activePreviewUrl.value = ''
  activeBlob.value = null
}

onBeforeUnmount(clearPoster)

async function buildPoster(tag: FanTag) {
  clearPoster()
  const token = buildToken
  const format = activeFormat.value
  isGenerating.value = true
  try {
    const current = await $fetch<{ tag: FanTag | null }>('/api/tags/' + tag.id)
    if (token !== buildToken || !current.tag) return
    const source = current.tag.is_owner && personalize.value ? current.tag : { ...current.tag, name: '', comment: '' }
    const result = await renderPoster(source, format)
    if (token !== buildToken || !result) return
    const blob = await canvasToBlob(result.canvas)
    if (!blob || token !== buildToken) return
    metrics.souvenir(format, [tag.id, clean.value, personalize.value].join(':'))
    activeBlob.value = blob
    activePreviewUrl.value = URL.createObjectURL(blob)
    trackEvent('poster_ready', { format })
  } catch {
    // The ordinary link stays available if the browser cannot export a crop.
  } finally {
    if (token === buildToken) isGenerating.value = false
  }
}

watch([activeFormat, clean, personalize], () => {
  if (posterTag.value) void buildPoster(posterTag.value)
})

watch(
  posterTag,
  async (tag) => {
    if (!tag) {
      clearPoster()
      clean.value = false
      personalize.value = false
      manualCopy.value = false
      downloadedThisOpen.value = false
      copiedLink.value = false
      return
    }
    downloadedThisOpen.value = false
    copiedLink.value = false
    await nextTick()
    if (modalEl.value && $gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $gsap.fromTo(
        modalEl.value,
        { opacity: 0, scale: 0.95, y: 16 },
        { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'power3.out' }
      )
    }
    await buildPoster(tag)
  }
)

function selectFormat(format: PosterFormat): void {
  if (activeFormat.value === format) return
  activeFormat.value = format
  trackEvent('poster_format_switch', { format })
}

function posterFileName(): string {
  const matchSlug = activeMatch.value?.slug || 'gremio360'
  return `${matchSlug}-${activeFormat.value}.png`
}

function downloadPoster(): void {
  const url = activePreviewUrl.value
  if (!url || !posterTag.value || !import.meta.client) return
  downloadedThisOpen.value = true
  trackEvent('poster_download', {
    format: activeFormat.value,
    tag_sector: posterTag.value.sector,
    is_owner: Boolean(posterTag.value.is_owner)
  })
  const link = document.createElement('a')
  link.href = url
  link.download = posterFileName()
  link.click()
  metrics.souvenir(activeFormat.value, '', true)
}

async function sharePoster(): Promise<void> {
  metrics.share('native')
  const tag = posterTag.value
  const blob = activeBlob.value
  if (!tag || !blob || !import.meta.client) return
  const base = {
    tag_sector: tag.sector,
    is_owner: Boolean(tag.is_owner),
    format: activeFormat.value,
    method: 'native_share'
  }
  try {
    const file = new File([blob], posterFileName(), { type: 'image/png' })
    await navigator.share({
      files: [file],
      title: resolvedTexts.value.posterBrand,
      text: shareCaption.value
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

function shareToWhatsApp(): void {
  metrics.share('whatsapp')
  if (!import.meta.client || !posterTag.value) return
  trackEvent('poster_share', {
    tag_sector: posterTag.value.sector,
    method: 'whatsapp',
    outcome: 'opened'
  })
  const url = `https://wa.me/?text=${encodeURIComponent(shareCaption.value)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

function shareToX(): void {
  metrics.share('x')
  if (!import.meta.client || !posterTag.value) return
  trackEvent('poster_share', {
    tag_sector: posterTag.value.sector,
    method: 'x_twitter',
    outcome: 'opened'
  })
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareCaption.value)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

async function copyDeepLink(): Promise<void> {
  metrics.share('copy')
  if (!import.meta.client || !posterTag.value) return
  try {
    await navigator.clipboard.writeText(tagDeepLink.value)
    manualCopy.value = false
    copiedLink.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedLink.value = false
    }, 2400)
    trackEvent('poster_share', {
      tag_sector: posterTag.value.sector,
      method: 'copy_link',
      outcome: 'copied'
    })
  } catch {
    manualCopy.value = true
  }
}

async function handleSubscribe(): Promise<void> {
  if (isSubscribing.value || !subscriberContact.value.trim()) return
  isSubscribing.value = true
  subscriberMessage.value = ''
  try {
    const res = await $fetch<{ ok: boolean; alreadySubscribed: boolean; channel: string }>(
      '/api/subscribers/create',
      {
        method: 'POST',
        body: {
          contact: subscriberContact.value.trim(),
          matchSlug: activeMatch.value?.slug || 'latest',
          source: 'poster_modal'
        }
      }
    )
    subscriberStatus.value = 'saved'
    subscriberMessage.value = res.alreadySubscribed
      ? 'Você já está na lista do GREMIO360!'
      : 'Pronto! Vamos avisar você quando sair a próxima foto do GREMIO360.'
    subscriberContact.value = ''
    try {
      localStorage.setItem('megafoto_subscribed', '1')
    } catch {
      // ignore
    }
    trackEvent('next_match_subscribe', { channel: res.channel })
  } catch (err: unknown) {
    const apiErr = err as { data?: { message?: string }; message?: string }
    subscriberStatus.value = 'error'
    subscriberMessage.value =
      apiErr?.data?.message || 'Informe um e-mail válido ou WhatsApp com DDD.'
  } finally {
    isSubscribing.value = false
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
  sheet.reset()
  if (posterTag.value) {
    trackEvent('poster_close', {
      downloaded: downloadedThisOpen.value,
      format: activeFormat.value
    })
  }
  setPosterTag(null)
}
const sheet = useBottomSheet(closePoster)
</script>

<template>
  <Teleport to="body">
    <G3Dialog
      v-if="posterTag"
      layout="studio"
      aria-label="Pôster"
      @cancel.prevent="closePoster"
      @click.self="closePoster"
    >
      <section
        ref="modalEl"
        class="g3-studio-panel flex w-full flex-col overflow-hidden font-ui sm:max-w-[460px] md:max-w-[840px]"
        :class="{ 'g3-studio-panel--expanded': sheet.expanded.value }"
        :style="sheet.panelStyle.value"
        @click.stop
      >
        <G3Button
          variant="quiet"
          type="button"
          class="g3-drawer-handle-btn shrink-0"
          :aria-expanded="sheet.expanded.value"
          aria-label="Expandir ou fechar painel"
          @pointerdown="sheet.onPointerDown"
          @pointermove="sheet.onPointerMove"
          @pointerup="sheet.onPointerUp"
          @pointercancel="sheet.onPointerCancel"
          @keydown.enter.prevent="sheet.toggle()"
          @keydown.space.prevent="sheet.toggle()"
        >
          <span class="g3-drawer-handle" aria-hidden="true" />
        </G3Button>
        <header class="g3-drawer-header flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-3 sm:px-5 sm:pt-4">
          <div class="min-w-0">
            <p class="font-mono text-[10px] uppercase tracking-widest text-accent">
              {{ resolvedTexts.posterBrand }} • PÔSTER COM QR CODE
            </p>
            <h3 class="mt-0.5 truncate font-condensed text-2xl font-extrabold uppercase leading-tight tracking-normal text-[var(--ink)]">
              {{ posterTag.name }}
            </h3>
          </div>
          <G3Button
            variant="quiet"
            type="button"
            aria-label="Fechar pôster"
            class="g3-close"
            @click="closePoster"
          >
            ×
          </G3Button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-5">
          <!-- Coluna esquerda: Palco do pôster -->
          <div class="space-y-2">
            <div class="flex items-center justify-center overflow-hidden rounded-sm border border-[var(--line)] bg-[var(--bg)] p-2 sm:p-3">
              <div
                v-if="isGenerating || !activePreviewUrl"
                class="flex aspect-[4/5] max-h-[40dvh] w-full items-center justify-center px-4 text-center font-mono text-xs uppercase tracking-widest text-[var(--ink-muted)] md:max-h-[60dvh]"
              >
                {{ isGenerating ? 'GERANDO POSTER...' : 'Não conseguimos gerar a foto. Tu pode copiar o link abaixo.' }}
              </div>
              <img
                v-else
                :src="activePreviewUrl"
                :alt="`Poster ${resolvedTexts.posterBrand} de ${posterTag.name}`"
                class="mx-auto block max-h-[40dvh] w-auto object-contain md:max-h-[60dvh]"
              />
            </div>
            <p class="text-center font-mono text-[11px] tabular-nums uppercase tracking-wider text-[var(--ink-muted)]">
              [ {{ formatLabel }} ]
            </p>
          </div>

          <!-- Coluna direita: Controles, ações e alerta -->
          <div class="mt-4 space-y-3 md:mt-0">
            <div class="grid grid-cols-2 gap-1.5" role="group" aria-label="Formato do pôster">
              <G3Button
                v-for="fmt in [
                  { id: 'story', label: 'STORIES (9:16)' },
                  { id: 'feed', label: 'FEED (4:5)' },
                  { id: 'square', label: 'QUADRADO' },
                  { id: 'preview', label: 'POSTER' }
                ] as const"
                :key="fmt.id"
                variant="quiet"
                type="button"
                class="flex min-h-11 items-center justify-center rounded-sm border px-2 font-mono text-[11px] uppercase tracking-wider transition-colors"
                :class="
                  activeFormat === fmt.id
                    ? 'border-[var(--celeste)] bg-[var(--celeste)] font-bold text-[var(--on-celeste)]'
                    : 'border-[var(--line-strong)] bg-[var(--surface-raised)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                "
                @click="selectFormat(fmt.id)"
              >
                {{ fmt.label }}
              </G3Button>
            </div>

            <div class="flex flex-wrap gap-2 text-xs">
              <label class="g3-check-chip flex-1">
                <input v-model="clean" type="checkbox" class="h-4 w-4 accent-[var(--celeste)]" />
                <span>Foto sem moldura</span>
              </label>
              <label v-if="posterTag.is_owner && !clean" class="g3-check-chip flex-1">
                <input v-model="personalize" type="checkbox" class="h-4 w-4 accent-[var(--celeste)]" />
                <span>Incluir meu nome e recado</span>
              </label>
            </div>

            <!-- Primary share / download actions -->
            <div class="flex gap-2">
              <G3Button
                variant="primary"
                type="button"
                :disabled="!activePreviewUrl || (canShareFiles && !activeBlob)"
                class="flex-1"
                @click="onPrimaryAction"
              >
                {{
                  canShareFiles
                    ? activeBlob
                      ? `${resolvedTexts.posterShareLabel} (${formatLabel})`
                      : 'GERANDO...'
                    : `${resolvedTexts.posterDownloadLabel} (${formatLabel})`
                }}
              </G3Button>
              <G3Button
                v-if="canShareFiles"
                type="button"
                :disabled="!activePreviewUrl"
                class="g3-small-action"
                @click="downloadPoster"
              >
                BAIXAR
              </G3Button>
            </div>

            <!-- Direct social & deep-link sharing bar -->
            <div class="grid grid-cols-3 gap-2">
              <G3Button
                type="button"
                class="g3-small-action w-full whitespace-nowrap !px-1.5 !border-emerald-400/35 !text-emerald-300"
                @click="shareToWhatsApp"
              >
                WHATSAPP
              </G3Button>
              <G3Button
                type="button"
                class="g3-small-action w-full whitespace-nowrap !px-1.5"
                @click="shareToX"
              >
                POSTAR NO X
              </G3Button>
              <G3Button
                type="button"
                class="g3-small-action w-full whitespace-nowrap !px-1.5"
                :class="copiedLink ? '!border-[var(--celeste)] !text-accent' : ''"
                @click="copyDeepLink"
              >
                {{ copiedLink ? 'COPIADO ✓' : 'COPIAR LINK' }}
              </G3Button>
            </div>

            <input
              v-if="manualCopy"
              readonly
              aria-label="Link da marcação"
              class="w-full select-text px-2.5 py-2 font-mono text-xs text-[var(--ink)]"
              :value="tagDeepLink"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <p v-if="!canShareFiles" class="text-center font-mono text-[11px] text-[var(--ink-muted)]">
              Dica: baixe no formato 9:16 e poste nos Stories com o link da sua marcação!
            </p>

            <!-- Audience capture: Next Megafoto alert -->
            <div class="g3-card-section space-y-2 p-3">
              <p class="font-mono text-[10px] uppercase tracking-wider text-accent">
                AVISE-ME DA PRÓXIMA FOTO DO GREMIO360
              </p>
              <p v-if="subscriberStatus === 'saved'" class="font-mono text-xs text-emerald-300">
                ✓ {{ subscriberMessage }}
              </p>
              <form v-else class="flex gap-2" @submit.prevent="handleSubscribe">
                <input
                  v-model="subscriberContact"
                  type="text"
                  placeholder="WhatsApp (DDD) ou e-mail"
                  class="min-w-0 flex-1 px-3 py-2 text-xs text-[var(--ink)] placeholder-white/35"
                />
                <G3Button
                  type="submit"
                  class="g3-small-action shrink-0 !border-[var(--celeste)] !text-accent"
                  :loading="isSubscribing"
                  :disabled="!subscriberContact.trim()"
                >
                  {{ isSubscribing ? '...' : 'AVISAR' }}
                </G3Button>
              </form>
              <p v-if="subscriberStatus === 'error'" class="font-mono text-[11px] text-[#ffabae]">
                {{ subscriberMessage }}
              </p>
            </div>
          </div>
        </div>
      </section>
    </G3Dialog>
  </Teleport>
</template>
