export default defineEventHandler((event) => {
  if (event.path.startsWith('/api/admin')) {
    setHeader(event, 'Cache-Control', 'no-store')
  }
})
