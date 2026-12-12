#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { neon } from '@neondatabase/serverless'

function loadEnvFile() {
  const envPath = resolve(process.cwd(), '.env')
  if (!existsSync(envPath)) return
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    let val = trimmed.slice(eqIdx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = val
  }
}

function parseArgs(argv) {
  const opts = {
    help: false,
    dryRun: false,
    slug: 'jogo-inaugural',
    title: '',
    tilesUrl: '',
    previewUrl: '',
    width: 0,
    height: 0,
    tileSize: 256
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--slug' && argv[i + 1]) opts.slug = argv[++i]
    else if (arg === '--title' && argv[i + 1]) opts.title = argv[++i]
    else if (arg === '--tiles-url' && argv[i + 1]) opts.tilesUrl = argv[++i]
    else if (arg === '--preview-url' && argv[i + 1]) opts.previewUrl = argv[++i]
    else if (arg === '--width' && argv[i + 1]) opts.width = Number(argv[++i])
    else if (arg === '--height' && argv[i + 1]) opts.height = Number(argv[++i])
    else if (arg === '--tile-size' && argv[i + 1]) opts.tileSize = Number(argv[++i])
  }
  return opts
}

function readLocalMeta() {
  const metaPath = resolve(process.cwd(), 'photos/tiles/meta.json')
  if (!existsSync(metaPath)) return null
  try {
    return JSON.parse(readFileSync(metaPath, 'utf8'))
  } catch {
    return null
  }
}

const DEFAULT_SECTORS = [
  { id: 'norte', label: 'SETOR NORTE', shortLabel: 'NORTE', x: 0.15, y: 0.31, zoom: 2.6 },
  { id: 'leste', label: 'SETOR LESTE', shortLabel: 'LESTE', x: 0.3, y: 0.2, zoom: 2.6 },
  { id: 'central', label: 'SETOR CENTRAL', shortLabel: 'CENTRAL', x: 0.5, y: 0.25, zoom: 2.2 },
  { id: 'sul', label: 'SETOR SUL', shortLabel: 'SUL', x: 0.7, y: 0.31, zoom: 2.6 },
  { id: 'oeste', label: 'SETOR OESTE', shortLabel: 'OESTE', x: 0.94, y: 0.45, zoom: 2.6 }
]

const DEFAULT_DICTIONARY = {
  siteTitle: 'MEGAFOTO',
  siteDescription:
    'Visualizador gigapixel interativo de arquibancada. Encontre-se na foto, marque sua presença e gere seu pôster compartilhável.',
  splashTitle: 'MEGAFOTO',
  headerBrand: 'MEGAFOTO',
  sponsor1: { text: '', image: '', link: '' },
  sponsor2: { text: '', image: '', link: '' },
  headerRightSub: 'TRANSMISSÃO OFICIAL',
  posterBrand: 'MEGAFOTO',
  adminBrand: 'MEGAFOTO',
  liveBadge: 'AO VIVO',
  matchVisitorsLabel: 'VISITAS JOGO',
  globalVisitorsLabel: 'VISITAS GLOBAIS',
  matchTagsLabel: 'TAGS JOGO',
  globalTagsLabel: 'TAGS GLOBAIS',
  cameraZoomLabel: 'CÂMERA',
  cameraCoordLabel: 'COORD.',
  newTagEyebrow: 'NOVA MARCAÇÃO',
  newTagTitle: 'EU ESTAVA AQUI',
  newTagSubmit: 'MARCAR PRESENÇA',
  shareButtonLabel: 'COMPARTILHAR VISÃO',
  ownerBadgeLabel: 'SUA MARCAÇÃO',
  onePinNotice:
    'Apenas 1 marcação por sessão nesta foto. Edite ou exclua seu pin dourado para mudar de lugar.',
  posterZoomLabel: 'ZOOM APROXIMADO',
  posterDownloadLabel: 'BAIXAR POSTER PNG',
  matchesArchiveLabel: 'OUTROS JOGOS'
}

async function main() {
  loadEnvFile()
  const opts = parseArgs(process.argv.slice(2))

  if (opts.help) {
    console.log(`Uso: node scripts/migrate_multimatch.mjs [opções]

Migra banco Neon Postgres legado (single-photo + .env) para esquema multi-match.

Opções:
  --dry-run            Mostra plano sem alterar o banco
  --slug <slug>        Slug do jogo inicial (padrão: jogo-inaugural)
  --title <titulo>     Título do jogo inicial
  --tiles-url <url>    URL base dos tiles (ex.: https://<r2-bucket>/<prefix> ou /tiles)
  --preview-url <url>  URL opcional de imagem preview
  --width <px>         Largura da foto em pixels (sobrescreve env/meta.json)
  --height <px>        Altura da foto em pixels (sobrescreve env/meta.json)
  --tile-size <px>     Tamanho do tile (padrão: 256)
`)
    return
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim()
  if (!databaseUrl) {
    console.error('Erro: DATABASE_URL não definida no ambiente ou .env.')
    process.exit(1)
  }

  const localMeta = readLocalMeta()
  const imageWidth =
    opts.width ||
    Number(process.env.NUXT_PUBLIC_MEGAFOTO_IMAGE_WIDTH || localMeta?.width || 16384)
  const imageHeight =
    opts.height ||
    Number(process.env.NUXT_PUBLIC_MEGAFOTO_IMAGE_HEIGHT || localMeta?.height || 6256)
  const tileSize = opts.tileSize || Number(localMeta?.tileSize || 256)
  const tilesBaseUrl = (
    opts.tilesUrl ||
    process.env.NUXT_PUBLIC_MEGAFOTO_TILES_BASE_URL ||
    '/tiles'
  ).replace(/\/+$/, '')

  console.log('[migrate] Alvo inicial:', {
    slug: opts.slug,
    tilesBaseUrl,
    imageWidth,
    imageHeight,
    tileSize,
    dryRun: opts.dryRun
  })

  if (opts.dryRun) {
    console.log('[migrate] Dry-run concluído. Nenhuma query executada.')
    return
  }

  const sql = neon(databaseUrl)

  await sql`
    CREATE TABLE IF NOT EXISTS site_stats (
      key text PRIMARY KEY,
      visitors integer NOT NULL DEFAULT 0,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS site_config (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS matches (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      slug text NOT NULL,
      title text NOT NULL,
      match_date timestamptz,
      is_published boolean NOT NULL DEFAULT true,
      is_featured boolean NOT NULL DEFAULT false,
      tiles_base_url text NOT NULL,
      preview_image_url text,
      image_width integer NOT NULL,
      image_height integer NOT NULL,
      tile_size integer NOT NULL DEFAULT 256,
      wrap_horizontal boolean NOT NULL DEFAULT true,
      home_team text NOT NULL,
      home_score text NOT NULL,
      away_team text NOT NULL,
      away_score text NOT NULL,
      match_minute text NOT NULL,
      venue text NOT NULL,
      competition text NOT NULL DEFAULT '',
      splash_title text,
      header_right_title text,
      header_right_sub text,
      poster_venue text,
      seo_title text,
      seo_description text,
      sectors_json text NOT NULL DEFAULT '[]',
      text_overrides_json text NOT NULL DEFAULT '{}',
      visitors integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS matches_slug_unique_idx ON matches (slug)`
  await sql`CREATE INDEX IF NOT EXISTS matches_feed_idx ON matches (is_published, is_featured, match_date, created_at)`

  const cfgRows = await sql`SELECT value FROM site_config WHERE key = 'main' LIMIT 1`
  let legacyTexts = {}
  let blockedWords = ['idiota', 'palavrao', 'spam']
  let existingDict = null

  if (cfgRows.length > 0) {
    try {
      const parsed = JSON.parse(cfgRows[0].value)
      if (parsed.texts) legacyTexts = parsed.texts
      if (parsed.dictionary) existingDict = parsed.dictionary
      if (Array.isArray(parsed.blockedWords)) blockedWords = parsed.blockedWords
    } catch {
      // ignore malformed
    }
  }

  const nextDict = {
    ...DEFAULT_DICTIONARY,
    ...(legacyTexts.splashTitle ? { splashTitle: legacyTexts.splashTitle } : {}),
    ...(legacyTexts.headerBrand ? { headerBrand: legacyTexts.headerBrand } : {}),
    ...(legacyTexts.headerRightSub ? { headerRightSub: legacyTexts.headerRightSub } : {}),
    ...(legacyTexts.posterBrand ? { posterBrand: legacyTexts.posterBrand } : {}),
    ...(existingDict ?? {})
  }
  delete nextDict.headerSub

  const nextCfgValue = JSON.stringify({ dictionary: nextDict, blockedWords })
  await sql`
    INSERT INTO site_config (key, value, updated_at)
    VALUES ('main', ${nextCfgValue}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
  `

  const statsRows = await sql`SELECT visitors FROM site_stats WHERE key = 'global' LIMIT 1`
  const globalVisitors = Number(statsRows[0]?.visitors ?? 0)

  const existingMatches = await sql`SELECT id, slug FROM matches ORDER BY is_featured DESC, created_at DESC LIMIT 1`
  let initialMatchId = existingMatches[0]?.id

  if (!initialMatchId) {
    const homeTeam = legacyTexts.homeTeam || 'GRE'
    const awayTeam = legacyTexts.awayTeam || 'ADV'
    const homeScore = legacyTexts.homeScore || '0'
    const awayScore = legacyTexts.awayScore || '0'
    const matchMinute = legacyTexts.matchMinute || "90'"
    const venue = legacyTexts.headerRightTitle || 'ESTÁDIO PRINCIPAL'
    const title = opts.title || `${homeTeam} × ${awayTeam}`

    const inserted = await sql`
      INSERT INTO matches (
        slug, title, match_date, is_published, is_featured,
        tiles_base_url, preview_image_url, image_width, image_height, tile_size, wrap_horizontal,
        home_team, home_score, away_team, away_score, match_minute, venue, competition,
        splash_title, header_right_title, header_right_sub, poster_venue,
        sectors_json, text_overrides_json, visitors
      ) VALUES (
        ${opts.slug}, ${title}, now(), true, true,
        ${tilesBaseUrl}, ${opts.previewUrl || null}, ${imageWidth}, ${imageHeight}, ${tileSize}, true,
        ${homeTeam}, ${homeScore}, ${awayTeam}, ${awayScore}, ${matchMinute}, ${venue}, ${legacyTexts.headerRightSub || ''},
        ${legacyTexts.splashTitle || null}, ${legacyTexts.headerRightTitle || null}, ${legacyTexts.headerRightSub || null}, ${legacyTexts.posterVenue || null},
        ${JSON.stringify(DEFAULT_SECTORS)}, '{}', ${globalVisitors}
      )
      RETURNING id
    `
    initialMatchId = inserted[0].id
    console.log(`[migrate] Jogo inicial criado: ${opts.slug} (${initialMatchId})`)
  } else {
    console.log(`[migrate] Jogo existente detectado: ${existingMatches[0].slug} (${initialMatchId})`)
  }

  // Garante tabela tags com match_id preenchido
  await sql`
    CREATE TABLE IF NOT EXISTS tags (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      x real NOT NULL,
      y real NOT NULL,
      name text NOT NULL,
      sector text NOT NULL,
      comment text NOT NULL,
      owner_token text,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `
  await sql`ALTER TABLE tags ADD COLUMN IF NOT EXISTS match_id uuid`
  await sql`UPDATE tags SET match_id = ${initialMatchId} WHERE match_id IS NULL`

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'tags_match_id_matches_id_fk'
      ) THEN
        ALTER TABLE tags
          ADD CONSTRAINT tags_match_id_matches_id_fk
          FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE;
      END IF;
    END $$;
  `
  await sql`ALTER TABLE tags ALTER COLUMN match_id SET NOT NULL`
  await sql`CREATE INDEX IF NOT EXISTS tags_match_created_idx ON tags (match_id, created_at)`
  await sql`CREATE INDEX IF NOT EXISTS tags_match_xy_idx ON tags (match_id, x, y)`
  await sql`CREATE INDEX IF NOT EXISTS tags_match_owner_idx ON tags (match_id, owner_token)`
  await sql`CREATE INDEX IF NOT EXISTS tags_created_at_idx ON tags (created_at)`

  const countRes = await sql`SELECT count(*)::int AS total FROM tags`
  console.log(`[migrate] Concluído com sucesso! Total de marcações vinculadas: ${countRes[0]?.total ?? 0}`)
}

main().catch((err) => {
  console.error('[migrate] Falhou:', err)
  process.exit(1)
})
