import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PLATFORM_DICTIONARY, resolveMatchTexts } from '../shared/defaults.ts'

test('default and legacy branding use GREMIO360 while custom match identities survive', () => {
  const match = { title: 'Teste', splashTitle: 'Megaphoto', textOverrides: { headerBrand: 'MEGAFOTO' } }
  const texts = resolveMatchTexts(DEFAULT_PLATFORM_DICTIONARY, match)
  for (const key of ['headerBrand', 'splashTitle', 'siteTitle', 'posterBrand', 'adminBrand']) {
    assert.equal(texts[key], 'GREMIO360')
  }
  assert.equal(resolveMatchTexts(DEFAULT_PLATFORM_DICTIONARY, { ...match, splashTitle: 'Derby' }).splashTitle, 'Derby')
})
