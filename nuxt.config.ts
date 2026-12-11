import { openSync, readSync, closeSync, existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function readJpegDimensions(filePath: string): { width: number; height: number } | null {
  if (!existsSync(filePath)) return null
  const fd = openSync(filePath, 'r')
  try {
    const header = Buffer.alloc(65536)
    const bytesRead = readSync(fd, header, 0, header.length, 0)
    if (bytesRead < 4 || header[0] !== 0xff || header[1] !== 0xd8) return null

    let offset = 2
    while (offset + 8 < bytesRead) {
      if (header[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = header[offset + 1] ?? 0
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x00) {
        offset += 2
        continue
      }
      const segmentLen = header.readUInt16BE(offset + 2)
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      if (isSof && offset + 8 < bytesRead) {
        const height = header.readUInt16BE(offset + 5)
        const width = header.readUInt16BE(offset + 7)
        if (width > 0 && height > 0) return { width, height }
      }
      if (segmentLen < 2) break
      offset += 2 + segmentLen
    }
    return null
  } catch {
    return null
  } finally {
    closeSync(fd)
  }
}

const PANORAMA_CANDIDATES = ['arena.jpg', 'sala.jpg']
const panoramaFile =
  PANORAMA_CANDIDATES.find((file) => existsSync(resolve(process.cwd(), 'public', file))) ??
  'arena.jpg'

function readTilesMeta(): { width: number; height: number } | null {
  const metaPath = resolve(process.cwd(), 'photos', 'tiles', 'meta.json')
  if (!existsSync(metaPath)) return null
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    return meta.width > 0 && meta.height > 0 ? { width: meta.width, height: meta.height } : null
  } catch {
    return null
  }
}

// photos/tiles/meta.json (gerado por scripts/generate_tiles.py) tem prioridade sobre public/arena.jpg.
const detectedPanorama =
  readTilesMeta() ?? readJpegDimensions(resolve(process.cwd(), 'public', panoramaFile))

export default defineNuxtConfig({
  compatibilityDate: '2025-03-01',
  devtools: { enabled: false },

  modules: ['@nuxtjs/tailwindcss'],

  // photos/ tem dezenas de milhares de tiles: não pode ser observada pelos watchers (EMFILE).
  ignore: ['photos/**'],
  watchers: { chokidar: { ignored: ['**/photos/**', '**/node_modules/**', '**/.git/**'] } },
  vite: { server: { watch: { ignored: ['**/photos/**'] } } },
  nitro: { watchOptions: { ignored: ['**/photos/**'] } },

  tailwindcss: {
    cssPath: '~/assets/css/main.css'
  },

  typescript: {
    strict: true,
    typeCheck: false
  },

  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL || '',
    adminPassword: process.env.ADMIN_PASSWORD || process.env.NUXT_ADMIN_PASSWORD,
    public: {
      megafoto: {
        imageWidth: Number(
          process.env.NUXT_PUBLIC_MEGAFOTO_IMAGE_WIDTH || detectedPanorama?.width || 16384
        ),
        imageHeight: Number(
          process.env.NUXT_PUBLIC_MEGAFOTO_IMAGE_HEIGHT || detectedPanorama?.height || 6256
        ),
        tileSize: 256,
        tilesBaseUrl: process.env.NUXT_PUBLIC_MEGAFOTO_TILES_BASE_URL || '/tiles',
        panoramaPreviewUrl: `/${panoramaFile}`
      }
    }
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'pt-BR'
      },
      title: 'GRÊMIO 360°',
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wdth,wght@62..125,400..900&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap'
        }
      ],
      meta: [
        { charset: 'utf-8' },
        {
          name: 'viewport',
          content:
            'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
        },
        {
          name: 'theme-color',
          content: '#050505'
        },
        {
          name: 'description',
          content:
            'Visualizador gigapixel interativo da torcida do Grêmio. Encontre-se na arquibancada, marque sua presença e gere seu pôster compartilhável.'
        }
      ]
    }
  }
})
