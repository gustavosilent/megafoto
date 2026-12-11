import { createReadStream, existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'

// Serve photos/tiles/** em /tiles/** (uso local). Em produção, aponte
// NUXT_PUBLIC_MEGAFOTO_TILES_BASE_URL para um CDN/storage.
const TILES_ROOT = resolve(process.cwd(), 'photos', 'tiles')

export default defineEventHandler((event) => {
  const rel = getRouterParam(event, 'path') || ''
  const file = resolve(TILES_ROOT, rel)

  if (file !== TILES_ROOT && !file.startsWith(TILES_ROOT + sep)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid path' })
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    throw createError({ statusCode: 404, statusMessage: 'Tile not found' })
  }

  setHeader(event, 'Content-Type', file.endsWith('.json') ? 'application/json' : 'image/jpeg')
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return sendStream(event, createReadStream(file))
})
