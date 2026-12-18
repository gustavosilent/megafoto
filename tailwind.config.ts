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
        surface: 'var(--surface)',
        ink: 'var(--ink)',
        gremio: 'var(--celeste)',
        accent: 'var(--celeste-light)'
      },
      fontFamily: {
        display: ['var(--font-display)'],
        ui: ['var(--font-sans)'],
        sans: ['var(--font-sans)'],
        condensed: ['var(--font-display)'],
        mono: ['var(--font-mono)']
      }
    }
  }
}
