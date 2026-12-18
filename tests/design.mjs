import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

test('all actions use shared controls except native panorama markers', () => {
  for (const dir of ['components','pages']) {
    for (const file of readdirSync(dir).filter(f => f.endsWith('.vue') && f !== 'G3Button.vue')) {
      const source = readFileSync(dir + '/' + file, 'utf8')
      for (const [button] of source.matchAll(/<button\b.*?<\/button>/gs)) {
        assert.match(button, /data-megafoto-overlay/, file)
      }
    }
  }
})

test('gallery covers every G3 component and all four action variants', () => {
  const guide = readFileSync('pages/styleguide.vue', 'utf8')
  for (const file of readdirSync('components').filter(name => /^G3.*\.vue$/.test(name))) {
    assert.ok(guide.includes('<' + file.slice(0, -4)), file)
  }
  for (const variant of ['primary', 'secondary', 'danger', 'quiet']) {
    assert.ok(guide.includes("'" + variant + "'"))
  }
})
