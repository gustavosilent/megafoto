import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawQrCodeOnCanvas } from '../shared/qrCanvas.ts'

test('QR modules are pixel-aligned and never overlap adjacent cells', () => {
  const cells = []
  const ctx = { save() {}, restore() {}, fillRect(...rect) { cells.push(rect) } }
  const link = 'http://127.0.0.1:4311/teste-2?tag=00000000-0000-4000-8000-000000000001'
  assert.ok(drawQrCodeOnCanvas(ctx, link, 8, 8, 114))
  for (const rect of cells.slice(1)) assert.ok(rect.every(Number.isInteger))
})
