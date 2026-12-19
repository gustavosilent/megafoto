import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

export async function souvenirs(page) {
  await page.getByText('VER MINHA MARCAÇÃO').click()
  await page.getByText(/GERAR MEU PÔSTER AGORA|COMPARTILHAR VISÃO/).click()
  const modal = page.locator('section').filter({ has: page.getByLabel('Fechar pôster') })
  const formatHeights = []
  for (const label of ['STORIES (9:16)', 'FEED (4:5)', 'Quadrado', 'Prévia']) {
    const box = await modal.getByText(label, { exact: true }).boundingBox()
    assert.ok(box && box.height >= 44, 'format button height >= 44 for ' + label)
    formatHeights.push(Math.round(box.height))
  }
  assert.ok(formatHeights.every(h => h === formatHeights[0]), 'format buttons should share uniform height: ' + formatHeights.join(','))
  await modal.getByLabel('Foto sem moldura').check()
  for (const [label, w, h] of [['Quadrado',1080,1080], ['Prévia',1200,630], ['FEED (4:5)',1080,1350], ['STORIES (9:16)',1080,1920]]) {
    await modal.getByText(label, { exact: true }).click()
    const img = modal.locator('img[alt^="Poster"]')
    await img.waitFor()
    assert.deepEqual(await img.evaluate(async el => {
      await el.decode()
      const canvas = document.createElement('canvas')
      canvas.width = el.naturalWidth
      canvas.height = el.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(el, 0, 0)
      for (const x of [1, canvas.width / 2, canvas.width - 2]) {
        for (const y of [1, canvas.height / 2, canvas.height - 2]) {
          if (ctx.getImageData(x, y, 1, 1).data.join() !== '0,159,227,255') throw Error('Crop mismatch')
        }
      }
      return [el.naturalWidth, el.naturalHeight]
    }), [w,h])
  }
  await modal.getByLabel('Foto sem moldura').uncheck()
  const brandedImg = modal.locator('img[alt^="Poster"]')
  await brandedImg.waitFor()
  // Verify the centered splash title is rendered directly above the scoreboard on the 1080x1920 Story poster
  const titlePixels = await brandedImg.evaluate(async el => {
    await el.decode()
    const canvas = document.createElement('canvas')
    canvas.width = el.naturalWidth
    canvas.height = el.naturalHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(el, 0, 0)
    const xStart = Math.floor(canvas.width / 2 - 220)
    const yStart = 200
    const imgData = ctx.getImageData(xStart, yStart, 440, 52).data
    let bright = 0
    for (let i = 0; i < imgData.length; i += 4) {
      const lum = (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3
      if (lum > 200) bright++
    }
    return { width: canvas.width, height: canvas.height, bright }
  })
  assert.deepEqual([titlePixels.width, titlePixels.height], [1080, 1920])
  assert.ok(titlePixels.bright > 200, 'centered splash title should render bright pixels above scoreboard, got ' + titlePixels.bright)
  if (process.env.QA_POSTER) {
    const { writeFileSync } = await import('node:fs')
    const dataUrl = await brandedImg.evaluate(async el => {
      await el.decode()
      const canvas = document.createElement('canvas')
      canvas.width = el.naturalWidth
      canvas.height = el.naturalHeight
      canvas.getContext('2d').drawImage(el, 0, 0)
      return canvas.toDataURL('image/png')
    })
    writeFileSync(process.env.QA_POSTER, Buffer.from(dataUrl.split(',')[1], 'base64'))
  }
  if (process.env.CHECK_QR) {
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') })
    const decoded = await modal.locator('img[alt^="Poster"]').evaluate(async el => {
      await el.decode()
      const canvas = document.createElement('canvas')
      canvas.width = el.naturalWidth
      canvas.height = el.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(el, 0, 0)
      return window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data
    })
    assert.match(decoded || '', /jogo-principal\?tag=[a-f0-9-]{36}$/)
    assert.equal(new URL(decoded).origin, new URL(page.url()).origin)
    const published = await (await fetch(decoded)).text()
    assert.ok(published.includes('Marcação na arquibancada'))
  }
  await modal.getByText(/^COMPARTILHAR \(/).click()
  assert.equal(await page.evaluate(() => window.shareCancelled), true)
  assert.equal(await page.evaluate(() => window.metrics.filter(e => e.name === 'souvenir_downloaded').length), 0)
  const download = page.waitForEvent('download')
  await modal.getByText('BAIXAR', { exact: true }).click()
  assert.match((await download).suggestedFilename(), /-story.png$/)
  await page.getByLabel('Fechar pôster').click()
}
