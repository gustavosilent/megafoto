import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const origin = 'http://127.0.0.1:4316'
const folder = '/private/tmp/m7-gallery'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(5000)
  await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const capture = name => page.screenshot({ path: folder + '/' + name + '.png' })
  await page.goto(origin)
  await page.getByText('Explorar livremente').click()
  await page.getByText('Histórias da arquibancada').waitFor()
  for (const width of [320,375,390,430,768,1024,1440,1920,844]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 844 })
    await page.waitForTimeout(300)
    await capture('viewer-' + width)
    const blocked = await page.locator('button:visible').evaluateAll(nodes => nodes.flatMap(el => {
      const {x,y,width,height} = el.getBoundingClientRect()
      if (width < 2 || el.disabled || el.hasAttribute('data-megafoto-overlay')) return []
      return el.contains(document.elementFromPoint(x+width/2,y+height/2)) ? [] : [el.innerText]
    }))
    if (blocked.length) errors.push({ width, blocked })
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/api/stories', route => route.abort(), { times: 1 })
  await page.getByText('Histórias da arquibancada').click()
  await page.getByText('Não conseguimos carregar as histórias.').waitFor()
  await capture('offline')
  await page.route('**/api/stories', route => route.fulfill({ json: { stories: [] } }))
  await page.getByText('Tentar novamente').click()
  await page.getByText('Ainda não há histórias neste jogo.').waitFor()
  await capture('empty')
  await page.getByLabel('Buscar torcedor na foto').click()
  await page.locator('dialog[open] input:visible').first().fill('Arquibancada '.repeat(24))
  await capture('search')
  await page.keyboard.press('Escape')
  await page.locator('dialog[open]').waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 1024, height: 900 })
  await page.goto(origin + '/styleguide')
  const trigger = page.getByText('Abrir painel').first()
  await trigger.waitFor()
  await capture('guide')
  await trigger.click()
  await page.getByText('Fechar').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
  assert.ok(await trigger.evaluate(el => el === document.activeElement))
  await page.goto(origin + '/admin')
  const password = page.locator('input[type=password]')
  await password.waitFor()
  await capture('login')
  if (process.env.QA_PASSWORD) {
    await password.fill(process.env.QA_PASSWORD)
    await password.press('Enter')
    await password.waitFor({ state: 'detached' })
    await page.waitForTimeout(500)
    await capture('admin')
    for (const [name, pattern] of Object.entries({
      matches: /JOGOS \/ FOTOS/i, subscribers: /INSCRITOS/i,
      dictionary: /DICIONÁRIO GLOBAL/i, words: /PALAVRAS BLOQUEADAS/i
    })) {
      await page.getByRole('button', { name: pattern }).first().click()
      await capture(name)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
