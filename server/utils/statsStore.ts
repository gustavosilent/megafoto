import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const LOCAL_STATS_PATH = resolve(process.cwd(), '.data/stats.json')

interface LocalStatsData {
  visitors: number
}

let cachedStats: LocalStatsData | null = null

function persistStats(data: LocalStatsData): void {
  try {
    mkdirSync(dirname(LOCAL_STATS_PATH), { recursive: true })
    const tmpPath = `${LOCAL_STATS_PATH}.tmp`
    writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8')
    renameSync(tmpPath, LOCAL_STATS_PATH)
  } catch {
    // Keep in-memory state if filesystem is read-only
  }
}

function loadStats(): LocalStatsData {
  if (cachedStats) return cachedStats

  if (existsSync(LOCAL_STATS_PATH)) {
    try {
      const raw = readFileSync(LOCAL_STATS_PATH, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<LocalStatsData>
      if (typeof parsed.visitors === 'number' && Number.isFinite(parsed.visitors) && parsed.visitors >= 0) {
        cachedStats = { visitors: Math.trunc(parsed.visitors) }
        return cachedStats
      }
    } catch {
      // Re-initialize cleanly
    }
  }

  cachedStats = { visitors: 0 }
  persistStats(cachedStats)
  return cachedStats
}

export function getLocalVisitors(): number {
  return loadStats().visitors
}

export function incrementLocalVisitors(): number {
  const stats = loadStats()
  stats.visitors += 1
  persistStats(stats)
  return stats.visitors
}
