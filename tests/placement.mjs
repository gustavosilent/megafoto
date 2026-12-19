import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const cwd = mkdtempSync(resolve(tmpdir(), 'megafoto-'))
const origin = 'http://127.0.0.1:41267'
const server = spawn(process.execPath, [resolve('.output/server/index.mjs')], {
  cwd, env: { HOST: '127.0.0.1', NUXT_ADMIN_PASSWORD: 'fixture-only', NUXT_PUBLIC_SITE_URL: origin, PORT: '41267', NUXT_PUBLIC_GA_MEASUREMENT_ID: 'off' },
  stdio: ['ignore', 'pipe', 'inherit']
})
let browser
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error('Fixture server exited before startup') })
  ])
  const { match, source } = await (await fetch(origin + '/api/matches/latest')).json()
  assert.equal(source, 'local')
  const data = { matchId: match.id, x: 0.5, y: match.imageHeight / match.imageWidth / 2,
    name: 'Fixture', sector: 'Central', comment: 'Teste' }
  const created = await fetch(origin + '/api/tags/create', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
  })
  assert.equal(created.status, 201)
  const { tag } = await created.json()
  const read = await fetch(origin + '/api/tags?matchId=' + match.id)
  assert.equal((await read.json()).tags.find(t => t.id === tag.id).is_owner, false)
  browser = await chromium.launch()
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error))
  const tile = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#009fe3'
    ctx.fillRect(0, 0, 256, 256)
    return canvas.toDataURL().split(',')[1]
  }), 'base64')
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/tiles/')) return route.fulfill({ contentType: 'image/png', body: tile })
    return route.continue()
  })
  await page.addInitScript(() => {
    window.metrics = []
    navigator.canShare = () => true
    navigator.share = async () => {
      window.shareCancelled = true
      throw new DOMException('Cancelado', 'AbortError')
    }
    window.addEventListener('megafoto:metric', e => window.metrics.push(e.detail))
  })
  const pin = page.getByLabel('Abrir marcação de Fixture', { exact: true }).first()
  const card = page.getByLabel('Fechar marcação')
  const form = page.getByLabel('Cancelar marcação')
  const place = page.getByText('MARCAR MINHA PRESENÇA', { exact: true })
  const toggle = page.getByLabel('Mostrar ou ocultar marcações')
  const cancel = page.getByText('CANCELAR', { exact: true })
  const writes = []
  page.on('request', request => {
    if (request.url().includes('/api/tags') && request.method() !== 'GET') writes.push(request.method())
  })
  await page.goto(origin + '/?tag=' + tag.id)
  await card.waitFor()
  await page.waitForTimeout(220)
  const pinBoxInit = await pin.boundingBox()
  const crosshairBox = await page.locator('.z-30 .h-7.w-7').first().boundingBox()
  assert.ok(pinBoxInit && crosshairBox)
  assert.ok(Math.abs((pinBoxInit.x + pinBoxInit.width / 2) - (crosshairBox.x + crosshairBox.width / 2)) <= 1, 'pin and crosshair X must align')
  assert.ok(Math.abs((pinBoxInit.y + pinBoxInit.height / 2) - (crosshairBox.y + crosshairBox.height / 2)) <= 1, 'pin and crosshair Y must align')
  const openCard = page.locator('article[data-megafoto-overlay]')
  assert.notEqual(await openCard.evaluate(el => el.style.translate), 'none')
  const openCardBox = await openCard.boundingBox()
  const pinCenterX = pinBoxInit.x + pinBoxInit.width / 2
  assert.ok(openCardBox && openCardBox.y > 60, 'card should float beside pin instead of sticking to top')
  assert.ok(openCardBox.x >= pinCenterX || openCardBox.x + openCardBox.width <= pinCenterX, 'card should sit beside pin')
  await card.click()

  async function center() {
    await pin.hover()
    const box = await pin.boundingBox()
    return [box.x + box.width / 2, box.y + box.height / 2]
  }

  const [x, y] = await center()
  await place.click()
  await page.touchscreen.tap(x, y)
  assert.equal(await card.count(), 0, 'placement opened the existing card')
  await form.waitFor()
  const point = await page.locator('.z-40 > .h-7').first().boundingBox()
  assert.ok(Math.abs(point.x + point.width / 2 - x) <= 1)
  assert.ok(Math.abs(point.y + point.height / 2 - y) <= 1)
  await form.click()

  await place.click()
  await page.mouse.click(x + 65, y)
  await form.click()
  await place.click()
  await pin.evaluate(el => el.focus())
  assert.equal(await pin.evaluate(el => document.activeElement === el), false)
  const boxBeforeDrag = await pin.boundingBox()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 95, y + 10, { steps: 10 })
  await page.mouse.up()
  assert.ok(Math.abs((await pin.boundingBox()).x - boxBeforeDrag.x) > 10, 'drag should pan')
  await cancel.waitFor()
  assert.equal(await form.count() + await card.count(), 0)
  await cancel.click()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await pin.click()
  await card.click()
  await place.click()
  await page.keyboard.press('Escape')
  await pin.press('Enter')
  await card.click()

  await toggle.click()
  await place.click()
  await cancel.click()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(await pin.count(), 0)
  await toggle.click()
  await pin.click()
  await card.waitFor()
  await card.click()

  const cdp = await page.context().newCDPSession(page)
  const touch = (type, distances) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: distances.map((dx, id) => ({ x: x + dx, y, id }))
  })
  await place.click()
  const zoom = page.getByText(/\[\d+\.\d+X\]/)
  const beforePinch = await zoom.innerText()
  await touch('touchStart', [0, 60])
  await touch('touchMove', [-40, 100])
  await touch('touchEnd', [])
  await page.waitForFunction(([el, before]) => el.innerText !== before, [
    await zoom.elementHandle(), beforePinch
  ])
  await cancel.waitFor()
  await touch('touchStart', [0])
  await touch('touchCancel', [])
  await cancel.waitFor()
  assert.equal(await form.count() + await card.count(), 0)
  await cancel.click()

  const metrics = await page.evaluate(() => window.metrics)
  const count = name => metrics.filter(e => e.name === name).length
  for (const name of ['panorama_opened', 'panorama_ready', 'first_interaction']) {
    assert.equal(count(name), 1, name)
  }
  assert.equal(count('tag_position_selected'), 2)
  assert.equal(count('tag_started'), count('tag_abandoned'))
  assert.equal(count('tag_submitted'), 0)
  assert.ok(metrics.every(e => e.entry_source === 'tag'))
  assert.ok(!JSON.stringify(metrics).includes(tag.id))

  // Enter before the deep-link timer fires, then advance past auto-focus.
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.reload()
  await page.locator('.openseadragon-canvas').waitFor({ state: 'attached' })
  await place.evaluate(el => el.click())
  await page.clock.runFor(600)
  await pin.waitFor({ state: 'attached' })
  assert.equal(await cancel.count(), 1)
  assert.equal(await card.count() + await form.count(), 0)
  assert.deepEqual(writes, [])
  assert.deepEqual(errors, [])
  await page.clock.resume()
  const { tagging } = await import('./tagging.mjs')
  await tagging(page, origin, data)
  await page.context().clearCookies()
  const { onboarding } = await import('./onboarding.mjs')
  await onboarding(page, origin)
  const { links } = await import('./links.mjs')
  await links(page, origin, match, tag)
  const { invitations, invitationJourney } = await import('./invitations.mjs')
  await invitations(origin, data)
  await invitationJourney(page)
  const { souvenirs } = await import("./souvenirs.mjs")
  await souvenirs(page)
  const { passport } = await import("./passport.mjs")
  await passport(origin, data, match, tag, cwd)
  const { stories } = await import("./stories.mjs")
  await stories(origin, data)
  const events = await page.evaluate(() => window.metrics)
  for (const name of ['shared_link_opened','referred_tag_created','tag_submitted','souvenir_downloaded']) {
    assert.equal(events.filter(e => e.name === name).length, 1, name)
  }
  assert.ok(!JSON.stringify(events).includes(new URL(page.url()).hash.slice(1)))
  const { passportJourney, challengeJourney } = await import('./refinement.mjs')
  await passportJourney(page)
  await challengeJourney(page, origin)
  const { engagementJourney } = await import('./engagement.mjs')
  await engagementJourney(page, origin, data)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(origin + '/next-match?tag=missing')
  await page.waitForFunction(() => window.metrics.some(e => e.name === 'panorama_ready'))
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    await place.click({ trial: true })
    const passportBtn = page.getByText('Passaporte', { exact: true })
    const storiesBtn = page.getByRole('button', { name: 'Histórias da arquibancada', exact: true })
    await passportBtn.click({ trial: true })
    await storiesBtn.click({ trial: true })
    const tools = [page.getByLabel('Aumentar zoom'), page.getByLabel('Diminuir zoom'), page.getByRole('button', { name: 'Mapa', exact: true })]
    if (width < 640) {
      for (const control of tools) assert.equal(await control.isVisible(), false, 'desktop control should hide on mobile at ' + width)
      assert.equal(await page.getByLabel('Setores do estádio').isVisible(), false, 'sector nav should hide on mobile at ' + width)
      const pBox = await passportBtn.boundingBox()
      const sBox = await storiesBtn.boundingBox()
      assert.ok(pBox && sBox)
      assert.equal(pBox.y, sBox.y)
      assert.ok(Math.abs(pBox.width - sBox.width) <= 2, 'passport and stories widths must match on mobile')
      assert.ok(pBox.height >= 44 && sBox.height >= 44)
      const dockBoxes = await page.locator('.viewer-dock button:visible').evaluateAll(els =>
        els.map(el => ({ w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
      )
      assert.ok(dockBoxes.length >= 2)
      for (const box of dockBoxes) {
        assert.ok(box.h >= 44)
        assert.ok(Math.abs(box.w - dockBoxes[0].w) <= 2, 'dock buttons should share width on mobile at ' + width)
      }
    } else {
      let last = await passportBtn.boundingBox()
      for (const control of tools) {
        await control.click({ trial: true })
        const box = await control.boundingBox()
        assert.ok(last.x + last.width <= box.x, 'control overlap at ' + width)
        if (control !== tools[0]) assert.equal(last.y, box.y)
        last = box
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  assert.deepEqual(errors, [])
  console.log('All local viewer, sharing, invitation, passport and story journeys passed')
} finally {
  await browser?.close()
  server.kill()
  rmSync(cwd, { recursive: true, force: true })
}
