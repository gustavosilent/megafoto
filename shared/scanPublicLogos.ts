import { existsSync, readdirSync } from 'node:fs'
import { extname, relative, resolve, sep } from 'node:path'

export interface ScannedPublicLogo {
  label: string
  url: string
}

const IMAGE_EXTENSIONS = new Set(['.png', '.svg', '.webp', '.jpg', '.jpeg', '.avif'])
const IGNORED_DIRECTORIES = new Set(['tiles'])

function walkPublicDirectory(rootDir: string, currentDir: string, out: ScannedPublicLogo[]): void {
  let entries
  try {
    entries = readdirSync(currentDir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue

    const fullPath = resolve(currentDir, entry.name)
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue
      walkPublicDirectory(rootDir, fullPath, out)
      continue
    }

    if (!entry.isFile()) continue
    const ext = extname(entry.name).toLowerCase()
    if (!IMAGE_EXTENSIONS.has(ext)) continue

    const relPath = relative(rootDir, fullPath)
    const segments = relPath.split(sep).filter(Boolean)
    if (!segments.length) continue

    const label = segments.join('/')
    const url = '/' + segments.map((seg) => encodeURIComponent(seg)).join('/')
    out.push({ label, url })
  }
}

export function scanPublicLogos(dirs: string[], seed: ScannedPublicLogo[] = []): ScannedPublicLogo[] {
  const byUrl = new Map<string, ScannedPublicLogo>()

  for (const item of seed) {
    if (item && item.url && item.label) {
      byUrl.set(item.url, { label: item.label, url: item.url })
    }
  }

  for (const dir of dirs) {
    if (!dir || !existsSync(dir)) continue
    const found: ScannedPublicLogo[] = []
    walkPublicDirectory(dir, dir, found)
    for (const item of found) {
      byUrl.set(item.url, item)
    }
  }

  return Array.from(byUrl.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
}
