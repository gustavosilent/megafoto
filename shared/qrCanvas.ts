/**
 * Lightweight, zero-dependency QR Code generator (Byte mode, ECC Level L, Versions 1-6)
 * for stamping scannable deep-link QR codes directly onto the Megafoto Canvas poster.
 */

interface QrVersionSpec {
  version: number
  size: number
  dataCodewords: number
  eccCodewords: number
  alignmentCenters: number[]
}

// ISO/IEC 18004 Table 9 — ECC Level L (single block for Versions 1..5, 2 blocks for Version 6)
const VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, eccCodewords: 7, alignmentCenters: [] },
  { version: 2, size: 25, dataCodewords: 34, eccCodewords: 10, alignmentCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, eccCodewords: 15, alignmentCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, eccCodewords: 20, alignmentCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, eccCodewords: 26, alignmentCenters: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, eccCodewords: 36, alignmentCenters: [6, 34] }
]

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
;(function initGaloisTables() {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!
  }
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!
}

function buildGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array<ArrayBufferLike> = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const root = GF_EXP[i]!
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j] ?? 0) ^ poly[j]!
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j]!, root)
    }
    poly = next
  }
  return poly
}

function computeReedSolomon(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = buildGeneratorPoly(eccLen)
  const msg = new Uint8Array(data.length + eccLen)
  msg.set(data, 0)
  for (let i = 0; i < data.length; i++) {
    const factor = msg[i]!
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] = msg[i + j]! ^ gfMul(gen[j]!, factor)
      }
    }
  }
  return msg.slice(data.length)
}

function encodeBytePayload(bytes: Uint8Array, totalDataCodewords: number): Uint8Array {
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1)
    }
  }

  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4)
  // Character count indicator (8 bits for versions 1-9)
  pushBits(bytes.length, 8)
  for (const b of bytes) {
    pushBits(b, 8)
  }

  const maxBits = totalDataCodewords * 8
  const terminator = Math.min(4, maxBits - bits.length)
  for (let i = 0; i < terminator; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const out = new Uint8Array(totalDataCodewords)
  const byteCount = bits.length / 8
  for (let i = 0; i < byteCount; i++) {
    let val = 0
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i * 8 + b]!
    }
    out[i] = val
  }

  let padIdx = 0
  const padBytes = [0xec, 0x11]
  for (let i = byteCount; i < totalDataCodewords; i++) {
    out[i] = padBytes[padIdx % 2]!
    padIdx += 1
  }
  return out
}

function buildCodewords(bytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const data = encodeBytePayload(bytes, spec.dataCodewords)

  // Version 6-L uses 2 equal blocks of (68 data, 18 ecc) interleaved
  if (spec.version === 6) {
    const b1 = data.slice(0, 68)
    const b2 = data.slice(68, 136)
    const e1 = computeReedSolomon(b1, 18)
    const e2 = computeReedSolomon(b2, 18)
    const merged = new Uint8Array(spec.dataCodewords + spec.eccCodewords)
    let cursor = 0
    for (let i = 0; i < 68; i++) {
      merged[cursor++] = b1[i]!
      merged[cursor++] = b2[i]!
    }
    for (let i = 0; i < 18; i++) {
      merged[cursor++] = e1[i]!
      merged[cursor++] = e2[i]!
    }
    return merged
  }

  const ecc = computeReedSolomon(data, spec.eccCodewords)
  const merged = new Uint8Array(spec.dataCodewords + spec.eccCodewords)
  merged.set(data, 0)
  merged.set(ecc, spec.dataCodewords)
  return merged
}

export function generateQrMatrix(text: string): { size: number; modules: Uint8Array } | null {
  const bytes = new TextEncoder().encode(text)
  // Byte mode overhead is 12 bits + up to 4 terminator bits = 2 bytes
  const spec = VERSION_SPECS.find((s) => bytes.length <= s.dataCodewords - 2)
  if (!spec) return null

  const size = spec.size
  const modules = new Uint8Array(size * size)
  const reserved = new Uint8Array(size * size)

  const setModule = (r: number, c: number, dark: boolean, isFunction = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    const idx = r * size + c
    modules[idx] = dark ? 1 : 0
    if (isFunction) reserved[idx] = 1
  }

  const drawFinder = (topR: number, topC: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr
        const c = topC + dc
        if (r < 0 || r >= size || c < 0 || c >= size) continue
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        setModule(r, c, inOuter && (isBorder || isCenter), true)
      }
    }
  }

  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0, true)
    setModule(i, 6, i % 2 === 0, true)
  }

  // Alignment patterns
  for (const rCenter of spec.alignmentCenters) {
    for (const cCenter of spec.alignmentCenters) {
      if (
        (rCenter <= 8 && cCenter <= 8) ||
        (rCenter <= 8 && cCenter >= size - 9) ||
        (rCenter >= size - 9 && cCenter <= 8)
      ) {
        continue
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setModule(rCenter + dr, cCenter + dc, dist === 0 || dist === 2, true)
        }
      }
    }
  }

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1
      reserved[i * size + 8] = 1
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8 * size + (size - 1 - i)] = 1
    reserved[(size - 1 - i) * size + 8] = 1
  }
  // Dark module
  setModule(4 * spec.version + 9, 8, true, true)

  // Place data bits (zigzag) with Mask 0: (r + c) % 2 === 0
  const codewords = buildCodewords(bytes, spec)
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let upward = true

  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc
        const idx = r * size + c
        if (reserved[idx]) continue
        let bit = 0
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3]! >>> (7 - (bitIdx & 7))) & 1
          bitIdx += 1
        }
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit
        modules[idx] = masked
      }
    }
    upward = !upward
  }

  // Format information for ECC Level L (01) + Mask 0 (000) => 15-bit BCH + mask 101010000010010 = 0x77c4
  const formatBits = 0x77c4
  for (let i = 0; i < 15; i++) {
    const bit = ((formatBits >>> i) & 1) === 1
    // Around top-left
    if (i < 6) setModule(i, 8, bit, true)
    else if (i < 8) setModule(i + 1, 8, bit, true)
    else setModule(8, 14 - i, bit, true)

    // Bottom-left & top-right
    if (i < 8) setModule(8, size - 1 - i, bit, true)
    else setModule(size - 15 + i, 8, bit, true)
  }

  return { size, modules }
}

export function drawQrCodeOnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  options?: { fg?: string; bg?: string; paddingModules?: number }
): boolean {
  const qr = generateQrMatrix(text)
  if (!qr) return false

  const pad = options?.paddingModules ?? 2
  const totalModules = qr.size + pad * 2
  // Fractional canvas rectangles blur edges and can bleed into white cells.
  const modulePx = Math.floor(boxSize / totalModules)
  if (modulePx < 1) return false
  const inset = (boxSize - qr.size * modulePx) / 2
  const left = Math.round(x + inset)
  const top = Math.round(y + inset)

  ctx.save()
  ctx.fillStyle = options?.bg ?? '#FFFFFF'
  ctx.fillRect(x, y, boxSize, boxSize)

  ctx.fillStyle = options?.fg ?? '#050505'
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        ctx.fillRect(
          left + c * modulePx,
          top + r * modulePx,
          modulePx,
          modulePx
        )
      }
    }
  }
  ctx.restore()
  return true
}
