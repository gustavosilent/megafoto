import { resolve } from 'node:path'
import { scanPublicLogos } from './shared/scanPublicLogos'

const buildTimePublicLogos = scanPublicLogos([resolve(process.cwd(), 'public')])

export default defineNuxtConfig({
  compatibilityDate: '2025-03-01',
  devtools: { enabled: false },

  css: ['~/design system/tokens.css'],
  hooks: {
    'pages:extend'(pages) {
      if (process.env.NODE_ENV !== 'development' && process.env.G360_QA !== '1') {
        const index = pages.findIndex(page => page.path === '/styleguide')
        if (index >= 0) pages.splice(index, 1)
      }
    }
  },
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
    adminPassword: process.env.ADMIN_PASSWORD || process.env.NUXT_ADMIN_PASSWORD || '',
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFromEmail: process.env.RESEND_FROM_EMAIL || '',
    publicLogos: buildTimePublicLogos,
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || '',
      recognitionScale: 0,
      gaMeasurementId: process.env.NUXT_PUBLIC_GA_MEASUREMENT_ID || ''
    }
  },

  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
      }
    },
    '/api/admin/**': {
      headers: {
        'Cache-Control': 'no-store'
      }
    },
    '/api/passport/**': {
      headers: {
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer'
      }
    },
    '/passaporte': {
      headers: {
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer'
      }
    }
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'pt-BR'
      },
      title: 'GREMIO360',
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Archivo+Black&family=Archivo:wdth,wght@62..125,400..900&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap'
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
        }
      ]
    }
  }
})
