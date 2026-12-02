<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { getGigapixelBridge, useMegafotoState } from '~/composables/useMegafotoState'
import type { FanTag, GigapixelConfig } from '~/types/megafoto'

const { posterTag, siteTexts, setPosterTag } = useMegafotoState()
const runtimeConfig = useRuntimeConfig()
const megafotoCfg = runtimeConfig.public.megafoto as unknown as GigapixelConfig
const { $gsap } = useNuxtApp()

const modalEl = ref<HTMLElement | null>(null)
const posterDataUrl = ref<string | null>(null)
const isGenerating = ref(false)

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

  // If remaining words exceeded maxLines, append ellipsis on last line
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

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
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

function drawBroadcastScoreboard(ctx: CanvasRenderingContext2D, canvasWidth: number): void {
  const topY = 58
  const boxH = 86
  const scoreW = 420
  const clockW = 132
  const gap = 12
  const totalW = scoreW + gap + clockW
  const startX = (canvasWidth - totalW) / 2

  // Card principal do placar (idêntico à tela principal)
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

  // Faixa azul Grêmio (esquerda) e branca (direita) chanfradas na base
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

  // Tipografia do placar: dinâmica conforme painel admin
  ctx.save()
  ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
  ctx.textBaseline = 'middle'
  const midY = topY + boxH / 2 - 2
  const parts = [
    { text: siteTexts.value.homeTeam, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: `  ${siteTexts.value.homeScore}  `, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: '×', font: '400 32px "Inter", sans-serif', color: 'rgba(255,255,255,0.5)' },
    { text: `  ${siteTexts.value.awayScore}  `, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' },
    { text: siteTexts.value.awayTeam, font: '800 50px "Archivo", sans-serif', color: '#F8F9FA' }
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

  // Card do minuto [ 84' ]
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
  ctx.fillText(`[ ${siteTexts.value.matchMinute} ]`, clockX + clockW / 2, topY + boxH / 2)
  ctx.restore()
}

async function buildPoster(tag: FanTag): Promise<void> {
  if (!import.meta.client) return
  isGenerating.value = true
  posterDataUrl.value = null

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready
    }

    const width = 1080
    const height = 1350
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#050505'
    ctx.fillRect(0, 0, width, height)

    const imageAspect =
      megafotoCfg.imageWidth > 0 ? megafotoCfg.imageHeight / megafotoCfg.imageWidth : 3456 / 5184
    const centerXNorm = Math.min(1, Math.max(0, tag.x))
    const centerYNorm = Math.min(1, Math.max(0, tag.y / imageAspect))

    let sourceImg: HTMLImageElement | null = null
    try {
      sourceImg = await loadImage(megafotoCfg.panoramaPreviewUrl || '/arena.jpg')
    } catch {
      sourceImg = null
    }

    let bgMarker = { markerX: width * 0.34, markerY: height * 0.42 }

    if (sourceImg && sourceImg.naturalWidth > 0) {
      // Fundo: recorte médio-próximo centrado no torcedor (mostra arquibancada + contexto)
      bgMarker = drawCroppedRegion(
        ctx,
        sourceImg,
        sourceImg.naturalWidth,
        sourceImg.naturalHeight,
        centerXNorm,
        centerYNorm,
        0.48,
        0,
        0,
        width,
        height
      )
    } else {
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

    // Vinheta cinematográfica superior e inferior (sem sobrepor o centro)
    const topGrad = ctx.createLinearGradient(0, 0, 0, 290)
    topGrad.addColorStop(0, 'rgba(5, 5, 5, 0.88)')
    topGrad.addColorStop(1, 'rgba(5, 5, 5, 0)')
    ctx.fillStyle = topGrad
    ctx.fillRect(0, 0, width, 290)

    const bottomGrad = ctx.createLinearGradient(0, 620, 0, height)
    bottomGrad.addColorStop(0, 'rgba(5, 5, 5, 0)')
    bottomGrad.addColorStop(0.36, 'rgba(5, 5, 5, 0.78)')
    bottomGrad.addColorStop(0.72, 'rgba(5, 5, 5, 0.94)')
    bottomGrad.addColorStop(1, 'rgba(5, 5, 5, 0.99)')
    ctx.fillStyle = bottomGrad
    ctx.fillRect(0, 620, width, height - 620)

    // Placar broadcast fiel ao da tela principal
    drawBroadcastScoreboard(ctx, width)

    // PiP Close-up (Zoom próximo de transmissão) — canto médio-superior direito
    if (sourceImg && sourceImg.naturalWidth > 0) {
      const pipSize = 328
      const pipX = width - 64 - pipSize
      const pipY = 216

      // Ponto no fundo + linha de conexão sutil (apenas se o ponto não estiver atrás do PiP)
      const markerInsidePip =
        bgMarker.markerX >= pipX - 24 &&
        bgMarker.markerX <= pipX + pipSize + 24 &&
        bgMarker.markerY >= pipY - 24 &&
        bgMarker.markerY <= pipY + pipSize + 24

      if (!markerInsidePip && bgMarker.markerY > 175 && bgMarker.markerY < 760) {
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

      // Sombra externa do quadro PiP
      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)'
      ctx.shadowBlur = 34
      ctx.shadowOffsetY = 14
      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.fillStyle = '#0B0D10'
      ctx.fill()
      ctx.restore()

      // Recorte close-up focado no torcedor e rosto (~230px na imagem 5184px)
      ctx.save()
      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.clip()
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'

      const pipFocus = drawCroppedRegion(
        ctx,
        sourceImg,
        sourceImg.naturalWidth,
        sourceImg.naturalHeight,
        centerXNorm,
        centerYNorm,
        0.045,
        pipX,
        pipY,
        pipSize,
        pipSize
      )

      // Gradiente sutil na base do PiP para a legenda
      const pipGrad = ctx.createLinearGradient(0, pipY + pipSize - 82, 0, pipY + pipSize)
      pipGrad.addColorStop(0, 'rgba(5, 5, 5, 0)')
      pipGrad.addColorStop(1, 'rgba(5, 5, 5, 0.88)')
      ctx.fillStyle = pipGrad
      ctx.fillRect(pipX, pipY + pipSize - 82, pipSize, 82)

      // Enquadramento sutil ao redor do rosto (sem ponto central para não tapar o torcedor)
      ctx.save()
      ctx.strokeStyle = 'rgba(0, 159, 227, 0.85)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(pipFocus.markerX, pipFocus.markerY, 44, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Micro-etiqueta do PiP
      ctx.font = '600 16px "IBM Plex Mono", monospace'
      ctx.fillStyle = '#009FE3'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      ctx.fillText('● ZOOM APROXIMADO', pipX + 18, pipY + pipSize - 16)
      ctx.restore()

      // Borda glass + realce ciano
      drawRoundedRectPath(ctx, pipX, pipY, pipSize, pipSize, 22)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    // ---- Bloco tipográfico inferior calculado de baixo para cima (zero sobreposição) ----
    const padX = 68
    const contentW = width - padX * 2
    const footerLineY = 1244

    // 1. Medir comentário (máx 3 linhas)
    ctx.font = 'italic 400 34px "Inter", sans-serif'
    const commentLines = layoutWrappedLines(ctx, `“${tag.comment}”`, contentW, 3)
    const commentLineH = 46
    const commentBlockH = commentLines.length * commentLineH

    // 2. Medir nome do torcedor em Archivo condensada (máx 2 linhas)
    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
    ctx.font = '800 84px "Archivo", sans-serif'
    const nameLines = layoutWrappedLines(ctx, tag.name.toUpperCase(), contentW, 2)
    const nameLineH = 82
    const nameBlockH = nameLines.length * nameLineH

    // 3. Medir altura do setor
    const sectorH = 30
    const gapSectorToName = 16
    const gapNameToComment = 24
    const gapCommentToFooter = 44

    const commentTopY = footerLineY - gapCommentToFooter - commentBlockH
    const nameTopY = commentTopY - gapNameToComment - nameBlockH
    const sectorTopY = nameTopY - gapSectorToName - sectorH

    // Desenhar Setor (azul Grêmio, condensado)
    ctx.save()
    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#009FE3'
    ctx.font = '700 28px "Archivo", sans-serif'
    ctx.fillText(tag.sector.toUpperCase(), padX, sectorTopY)

    // Desenhar Nome (branco, condensado extra-bold)
    ctx.fillStyle = '#F8F9FA'
    ctx.font = '800 84px "Archivo", sans-serif'
    nameLines.forEach((line, i) => {
      ctx.fillText(line, padX, nameTopY + i * nameLineH)
    })

    // Desenhar Comentário (itálico Inter)
    ;(ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'normal'
    ctx.fillStyle = 'rgba(248, 249, 250, 0.86)'
    ctx.font = 'italic 400 34px "Inter", sans-serif'
    commentLines.forEach((line, i) => {
      ctx.fillText(line, padX, commentTopY + i * commentLineH)
    })
    ctx.restore()

    // Rodapé limpo: MEGAFOTO DALEVUELTA  |  ARENA DO GRÊMIO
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
    ctx.fillText(siteTexts.value.posterBrand.toUpperCase(), padX, footerLineY + 24)

    ctx.fillStyle = 'rgba(248, 249, 250, 0.55)'
    ctx.textAlign = 'right'
    ctx.fillText(siteTexts.value.posterVenue.toUpperCase(), width - padX, footerLineY + 24)
    ctx.restore()

    posterDataUrl.value = canvas.toDataURL('image/png')
  } finally {
    isGenerating.value = false
  }
}

watch(
  posterTag,
  async (tag) => {
    if (!tag) {
      posterDataUrl.value = null
      return
    }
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

function downloadPoster(): void {
  if (!posterDataUrl.value || !posterTag.value || !import.meta.client) return
  const slug = posterTag.value.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  const link = document.createElement('a')
  link.href = posterDataUrl.value
  link.download = `megafoto-dalevuelta-${slug || 'torcedor'}.png`
  link.click()
}

function closePoster(): void {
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
            {{ siteTexts.posterBrand }} • POSTER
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
          :alt="`Poster Megafoto Dalevuelta de ${posterTag.name}`"
          class="mx-auto block max-h-[60dvh] w-auto object-contain"
        />
      </div>

      <div class="mt-4 flex gap-3">
        <button
          type="button"
          :disabled="!posterDataUrl"
          class="flex-1 rounded-lg bg-[#009FE3] py-3 font-condensed text-base font-bold uppercase tracking-wide text-black transition-colors hover:bg-white disabled:opacity-50"
          @click="downloadPoster"
        >
          BAIXAR POSTER PNG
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
