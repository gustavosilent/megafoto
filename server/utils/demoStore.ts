import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { CreateFanTagRequest, FanTag, UpdateFanTagRequest } from '~/types/megafoto'

const LOCAL_DB_PATH = resolve(process.cwd(), '.data/tags.json')

interface StoredFanTag {
  id: string
  x: number
  y: number
  name: string
  sector: string
  comment: string
  owner_token: string | null
  created_at: string
}

const NAMED_SEED_TAGS: StoredFanTag[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    x: 0.63,
    y: 0.305,
    name: 'BRUNO CARVALHO',
    sector: 'SETOR SUL / SUPERIOR',
    comment: 'Que atmosfera sensacional! Esse jogo é histórico!',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 8).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    x: 0.45,
    y: 0.2,
    name: 'TIAGO SILVEIRA',
    sector: 'SETOR CENTRAL / GOLD',
    comment: 'Noite histórica na Arena! Três gols pra lavar a alma.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 14).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    x: 0.75,
    y: 0.31,
    name: 'RAFAEL COSTA',
    sector: 'SETOR SUL / SUPERIOR',
    comment: 'Atmosfera inacreditável do início ao apito final.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 22).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    x: 0.15,
    y: 0.31,
    name: 'BEATRIZ LIMA',
    sector: 'SETOR NORTE / GERAL',
    comment: 'A Geral pulsando os 90 minutos sem parar de cantar!',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    x: 0.3,
    y: 0.19,
    name: 'LUCAS FERREIRA',
    sector: 'SETOR OESTE / SUPERIOR',
    comment: 'Visão perfeita de toda a festa tricolor na arquibancada.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 48).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    x: 0.55,
    y: 0.21,
    name: 'MARIANA SOUZA',
    sector: 'SETOR LESTE / GRAMADO',
    comment: 'Bem perto do bandeirão! Esse jogo entra pra memória.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 64).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000007',
    x: 0.85,
    y: 0.3,
    name: 'HENRIQUE VARGAS',
    sector: 'SETOR SUL / SUPERIOR',
    comment: 'Trouxe meu filho pela primeira vez e já saiu pé-quente.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 92).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000008',
    x: 0.08,
    y: 0.2,
    name: 'CAMILA ROCHA',
    sector: 'SETOR NORTE / GERAL',
    comment: 'Avalanche na comemoração do terceiro gol foi absurda!',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 115).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000009',
    x: 0.95,
    y: 0.45,
    name: 'DIOGO MENDES',
    sector: 'SETOR SUL / INFERIOR',
    comment: 'Arena lotada, energia absurda e 3 pontos garantidos.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 140).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000010',
    x: 0.25,
    y: 0.58,
    name: 'FELIPE BORBA',
    sector: 'SETOR LESTE / GRAMADO',
    comment: 'Dá pra ver até a gente comemorando perto do escanteio.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 175).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000011',
    x: 0.88,
    y: 0.19,
    name: 'ANDREIA PAZ',
    sector: 'SETOR OESTE / SUPERIOR',
    comment: 'A vista da arquibancada inteira ficou espetacular.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 205).toISOString()
  },
  {
    id: '10000000-0000-4000-8000-000000000012',
    x: 0.4,
    y: 0.6,
    name: 'GUSTAVO NUNES',
    sector: 'SETOR CENTRAL / GOLD',
    comment: 'Na beira do gramado vivendo cada lance com o Imortal.',
    owner_token: null,
    created_at: new Date(Date.now() - 1000 * 60 * 240).toISOString()
  }
]

/**
 * 88 marcações determinísticas extras (12 nomeadas + 88 = 100 tags no total)
 * espalhadas pelas arquibancadas de public/arena.jpg (x: 0..1, y: 0..0.667).
 */
const CROWD_REGIONS = [
  { sector: 'SETOR LESTE / SUPERIOR', x: [0.02, 0.98], y: [0.155, 0.235], weight: 28 },
  { sector: 'SETOR NORTE / GERAL', x: [0.015, 0.47], y: [0.275, 0.345], weight: 20 },
  { sector: 'SETOR SUL / SUPERIOR', x: [0.51, 0.975], y: [0.275, 0.34], weight: 22 },
  { sector: 'SETOR OESTE / SUPERIOR', x: [0.915, 0.99], y: [0.36, 0.56], weight: 8 },
  { sector: 'SETOR CENTRAL / GOLD', x: [0.02, 0.58], y: [0.52, 0.645], weight: 10 }
] as const

const CROWD_FIRST = [
  'ANA', 'PEDRO', 'JULIA', 'MATEUS', 'LARISSA', 'RODRIGO', 'BRUNA', 'EDUARDO',
  'LETÍCIA', 'VINÍCIUS', 'CAROL', 'MARCELO', 'GABRIEL', 'FERNANDA', 'THIAGO',
  'RENATA', 'LEONARDO', 'PATRÍCIA', 'CAIO', 'VANESSA', 'DIEGO', 'ALINE'
]

const CROWD_LAST = [
  'MACHADO', 'OLIVEIRA', 'RAMOS', 'PINTO', 'TEIXEIRA', 'MOURA', 'DUARTE',
  'FREITAS', 'BECKER', 'SCHMIDT', 'CARDOSO', 'RIBEIRO', 'AZEVEDO', 'GOMES',
  'MOREIRA', 'CASTRO', 'BARBOSA', 'NOGUEIRA'
]

const CROWD_COMMENTS = [
  'Arena lotada e coração na boca!',
  'Pela primeira vez com a família inteira.',
  'Essa avalanche eu nunca vou esquecer.',
  'Cantando os 90 minutos, sem parar!',
  'Imortal em qualquer lugar do mundo.',
  'Valeu cada quilômetro de estrada.',
  'Três a zero pra ficar marcado na história!',
  'A festa na arquibancada hoje foi de arrepiar.',
  'Estava chovendo mas a gente não arredou o pé!',
  'Que noite mágica na Arena do Grêmio!'
]

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildInitialSeedTags(): StoredFanTag[] {
  const list: StoredFanTag[] = NAMED_SEED_TAGS.map((tag) => ({ ...tag }))
  const rand = mulberry32(1903)
  let idx = 0

  for (const region of CROWD_REGIONS) {
    for (let i = 0; i < region.weight; i++) {
      idx += 1
      const first = CROWD_FIRST[Math.floor(rand() * CROWD_FIRST.length)] ?? 'ANA'
      const last = CROWD_LAST[Math.floor(rand() * CROWD_LAST.length)] ?? 'SILVA'
      list.push({
        id: `20000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
        x: Number((region.x[0] + rand() * (region.x[1] - region.x[0])).toFixed(4)),
        y: Number((region.y[0] + rand() * (region.y[1] - region.y[0])).toFixed(4)),
        name: `${first} ${last}`,
        sector: region.sector,
        comment: CROWD_COMMENTS[Math.floor(rand() * CROWD_COMMENTS.length)] ?? CROWD_COMMENTS[0]!,
        owner_token: null,
        created_at: new Date(Date.now() - 1000 * 60 * (250 + idx * 7)).toISOString()
      })
    }
  }

  return list
}

let cachedTags: StoredFanTag[] | null = null

function persistToDisk(records: StoredFanTag[]): void {
  try {
    mkdirSync(dirname(LOCAL_DB_PATH), { recursive: true })
    const tmpPath = `${LOCAL_DB_PATH}.tmp`
    writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf-8')
    renameSync(tmpPath, LOCAL_DB_PATH)
  } catch {
    // Keep in-memory state if filesystem is read-only (e.g. serverless)
  }
}

function loadStore(): StoredFanTag[] {
  if (cachedTags) return cachedTags

  if (existsSync(LOCAL_DB_PATH)) {
    try {
      const raw = readFileSync(LOCAL_DB_PATH, 'utf-8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedTags = parsed as StoredFanTag[]
        return cachedTags
      }
    } catch {
      // Corrupted file: re-seed cleanly
    }
  }

  cachedTags = buildInitialSeedTags()
  persistToDisk(cachedTags)
  return cachedTags
}

function toPublicTag(record: StoredFanTag, callerToken: string | null): FanTag {
  return {
    id: record.id,
    x: record.x,
    y: record.y,
    name: record.name,
    sector: record.sector,
    comment: record.comment,
    created_at: record.created_at,
    is_owner: Boolean(callerToken && record.owner_token && record.owner_token === callerToken)
  }
}

export interface LocalFanQueryFilter {
  minX?: number
  maxX?: number
  minY?: number
  maxY?: number
  limit?: number
}

export function getLocalFanTags(
  filter: LocalFanQueryFilter = {},
  callerToken: string | null = null
): FanTag[] {
  const store = loadStore()
  const limit = filter.limit ?? 500
  return store
    .filter((tag) => {
      if (filter.minX !== undefined && tag.x < filter.minX) return false
      if (filter.maxX !== undefined && tag.x > filter.maxX) return false
      if (filter.minY !== undefined && tag.y < filter.minY) return false
      if (filter.maxY !== undefined && tag.y > filter.maxY) return false
      return true
    })
    .slice(0, limit)
    .map((record) => toPublicTag(record, callerToken))
}

export function getLocalFanTagCount(): number {
  return loadStore().length
}

export function findLocalTagByOwner(ownerToken: string | null): FanTag | null {
  if (!ownerToken) return null
  const found = loadStore().find((t) => t.owner_token === ownerToken)
  return found ? toPublicTag(found, ownerToken) : null
}

export function adminDeleteLocalFanTag(id: string): boolean {
  const store = loadStore()
  const idx = store.findIndex((t) => t.id === id)
  if (idx === -1) return false
  store.splice(idx, 1)
  persistToDisk(store)
  return true
}

export function addLocalFanTag(payload: CreateFanTagRequest, ownerToken: string): FanTag {
  const store = loadStore()
  const created: StoredFanTag = {
    id: randomUUID(),
    x: payload.x,
    y: payload.y,
    name: payload.name.trim(),
    sector: payload.sector.trim(),
    comment: payload.comment.trim(),
    owner_token: ownerToken,
    created_at: new Date().toISOString()
  }
  store.unshift(created)
  persistToDisk(store)
  return toPublicTag(created, ownerToken)
}

export function updateLocalFanTag(
  id: string,
  payload: UpdateFanTagRequest,
  callerToken: string | null
): { status: 'ok'; tag: FanTag } | { status: 'not_found' | 'forbidden' } {
  const store = loadStore()
  const existing = store.find((t) => t.id === id)
  if (!existing) return { status: 'not_found' }
  if (!callerToken || !existing.owner_token || existing.owner_token !== callerToken) {
    return { status: 'forbidden' }
  }

  existing.name = payload.name.trim()
  existing.sector = payload.sector.trim()
  existing.comment = payload.comment.trim()
  persistToDisk(store)
  return { status: 'ok', tag: toPublicTag(existing, callerToken) }
}

export function deleteLocalFanTag(
  id: string,
  callerToken: string | null
): { status: 'ok' } | { status: 'not_found' | 'forbidden' } {
  const store = loadStore()
  const idx = store.findIndex((t) => t.id === id)
  if (idx === -1) return { status: 'not_found' }
  const existing = store[idx]!
  if (!callerToken || !existing.owner_token || existing.owner_token !== callerToken) {
    return { status: 'forbidden' }
  }

  store.splice(idx, 1)
  persistToDisk(store)
  return { status: 'ok' }
}
