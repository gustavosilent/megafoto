import type { Config } from 'tailwindcss'

export default <Partial<Config>>{
  content: [
    './app.vue',
    './components/**/*.{vue,js,ts}',
    './composables/**/*.{js,ts}',
    './plugins/**/*.{js,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue'
  ],
  theme: {
    extend: {
      colors: {
        glass: 'rgba(5, 5, 5, 0.7)',
        surface: '#050505',
        ink: '#F8F9FA',
        gremio: '#009FE3'
      },
      fontFamily: {
        display: ['"Archivo Black"', 'sans-serif'],
        ui: ['"Inter"', '"Geist"', '"Helvetica Neue"', 'sans-serif'],
        sans: ['"Inter"', '"Geist"', '"Helvetica Neue"', 'sans-serif'],
        condensed: ['"Archivo"', '"Archivo Narrow"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace']
      }
    }
  }
}
