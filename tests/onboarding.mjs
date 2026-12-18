import assert from 'node:assert/strict'

export async function onboarding(page, origin) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(origin)
  const hint = page.getByText('Explorar livremente', { exact: true })
  await hint.click()
  await page.reload()
  await page.locator('.openseadragon-canvas').waitFor()
  await page.waitForFunction(() => window.metrics.some(e => e.name === 'panorama_ready'))
  assert.equal(await hint.count(), 0)
  await page.goto(origin + '/?invite=fixture')
  await page.waitForFunction(() => window.metrics.some(e => e.name === 'panorama_ready'))
  assert.equal(await hint.count(), 0)
  await page.addInitScript(() => {
    if (location.hash !== '#no-storage') return
    Object.defineProperty(window, 'localStorage', { get() { throw Error('unavailable') } })
    Object.defineProperty(window, 'sessionStorage', { get() { throw Error('unavailable') } })
  })
  await page.goto(origin + '/#no-storage')
  await hint.waitFor()
  await page.keyboard.press('Escape')
  await page.getByText('MARCAR MINHA PRESENÇA').click()
  await page.getByText('Usar centro', { exact: true }).press('Enter')
  await page.getByLabel('Cancelar marcação').waitFor()
  await page.keyboard.press('Escape')
}
