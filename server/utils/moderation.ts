const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const LEET_CHAR_MAP: Record<string, string> = {
  a: '[a@4]',
  e: '[e3&]',
  i: '[i1!|]',
  o: '[o0]',
  s: '[s5$]',
  t: '[t7+]',
  b: '[b8]',
  g: '[g69]',
  z: '[z2]'
}

export function isValidUuid(id: string): boolean {
  return UUID_REGEX.test(id.trim())
}

export function sanitizePlainText(input: string): string {
  return input.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim()
}

function normalizeForModeration(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
}

function buildPattern(word: string, allowSubstringCollapsed: boolean): RegExp {
  const chars = word.replace(/\s+/g, '').split('')
  const parts = chars.map((ch) => {
    const mapped = LEET_CHAR_MAP[ch]
    if (mapped) return `${mapped}+`
    return `${ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}+`
  })

  if (allowSubstringCollapsed) {
    return new RegExp(parts.join(''), 'i')
  }

  const boundary = '[^a-z0-9@43&1!|05$7+8692]'
  return new RegExp(`(?:^|${boundary})${parts.join('[\\s._\\-*]*')}(?:$|${boundary})`, 'i')
}

export function findBlockedWordInText(blockedWords: string[], ...inputs: string[]): string | null {
  if (!blockedWords.length) return null

  const normalized = normalizeForModeration(inputs.join(' '))
  const collapsed = normalized.replace(/[\s._\-*]+/g, '')

  for (const rawWord of blockedWords) {
    const cleanWord = normalizeForModeration(rawWord).trim()
    if (!cleanWord) continue

    const spacedRx = buildPattern(cleanWord, false)
    if (spacedRx.test(normalized)) {
      return rawWord
    }

    // Evita evasão com espaços em palavras bloqueadas longas (ex: "i d 1 0 t 4")
    if (cleanWord.length >= 5) {
      const collapsedRx = buildPattern(cleanWord, true)
      if (collapsedRx.test(collapsed)) {
        return rawWord
      }
    }
  }

  return null
}
