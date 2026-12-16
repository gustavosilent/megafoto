import { z } from 'zod'
import { isSafeLinkUrl, isSafeMediaUrl, isValidMatchSlug, normalizeSlug } from '~/shared/defaults'

const optionalSafeMediaString = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || isSafeMediaUrl(val), 'URL de imagem inválida ou insegura.')

const optionalSafeLinkString = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || isSafeLinkUrl(val), 'URL de link inválida ou insegura.')

export const sponsorSlotSchema = z
  .object({
    text: z.string().trim().max(60).default(''),
    image: optionalSafeMediaString.default(''),
    link: optionalSafeLinkString.default('')
  })
  .strict()

export const dictionaryPatchSchema = z
  .object({
    siteTitle: z.string().trim().min(1).max(60).optional(),
    siteDescription: z.string().trim().min(1).max(260).optional(),
    splashTitle: z.string().trim().min(1).max(40).optional(),
    headerBrand: z.string().trim().min(1).max(40).optional(),
    sponsor1: sponsorSlotSchema.optional(),
    sponsor2: sponsorSlotSchema.optional(),
    headerRightSub: z.string().trim().min(1).max(60).optional(),
    posterBrand: z.string().trim().min(1).max(60).optional(),
    adminBrand: z.string().trim().min(1).max(40).optional(),
    liveBadge: z.string().trim().min(1).max(24).optional(),
    matchVisitorsLabel: z.string().trim().min(1).max(32).optional(),
    globalVisitorsLabel: z.string().trim().min(1).max(32).optional(),
    matchTagsLabel: z.string().trim().min(1).max(32).optional(),
    globalTagsLabel: z.string().trim().min(1).max(32).optional(),
    cameraZoomLabel: z.string().trim().min(1).max(24).optional(),
    cameraCoordLabel: z.string().trim().min(1).max(24).optional(),
    newTagEyebrow: z.string().trim().min(1).max(40).optional(),
    newTagTitle: z.string().trim().min(1).max(40).optional(),
    newTagSubmit: z.string().trim().min(1).max(40).optional(),
    shareButtonLabel: z.string().trim().min(1).max(40).optional(),
    ownerBadgeLabel: z.string().trim().min(1).max(40).optional(),
    onePinNotice: z.string().trim().min(1).max(220).optional(),
    posterZoomLabel: z.string().trim().min(1).max(40).optional(),
    posterDownloadLabel: z.string().trim().min(1).max(40).optional(),
    posterShareLabel: z.string().trim().min(1).max(40).optional(),
    matchesArchiveLabel: z.string().trim().min(1).max(40).optional()
  })
  .strict()

export const matchSectorSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(60),
  shortLabel: z.string().trim().min(1).max(24),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(2),
  zoom: z.number().min(0.5).max(32)
})

const safeMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((val) => isSafeMediaUrl(val), 'URL inválida ou insegura.')

const optionalSafeMediaUrlSchema = z
  .union([
    z.literal(''),
    z.null(),
    safeMediaUrlSchema
  ])
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))

export const upsertMatchSchema = z.object({
  slug: z
    .string()
    .trim()
    .transform((s) => normalizeSlug(s))
    .refine((s) => isValidMatchSlug(s), 'Slug inválido ou reservado (use minúsculas e hífens).'),
  title: z.string().trim().min(2).max(120),
  matchDate: z.string().trim().max(40).nullable().optional(),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  tilesBaseUrl: safeMediaUrlSchema,
  previewImageUrl: optionalSafeMediaUrlSchema,
  imageWidth: z.number().int().min(256).max(500000),
  imageHeight: z.number().int().min(256).max(500000),
  tileSize: z.number().int().min(64).max(2048).default(256),
  wrapHorizontal: z.boolean().default(true),
  homeTeam: z.string().trim().min(1).max(16),
  homeScore: z.string().trim().min(1).max(6),
  awayTeam: z.string().trim().min(1).max(16),
  awayScore: z.string().trim().min(1).max(6),
  matchMinute: z.string().trim().min(1).max(16),
  venue: z.string().trim().min(1).max(80),
  competition: z.string().trim().max(80).optional().default(''),
  splashTitle: z.string().trim().max(40).nullable().optional(),
  headerRightTitle: z.string().trim().max(80).nullable().optional(),
  headerRightSub: z.string().trim().max(80).nullable().optional(),
  posterVenue: z.string().trim().max(80).nullable().optional(),
  seoTitle: z.string().trim().max(120).nullable().optional(),
  seoDescription: z.string().trim().max(260).nullable().optional(),
  sectors: z.array(matchSectorSchema).min(1).max(20),
  textOverrides: dictionaryPatchSchema.optional().default({})
})

export const createTagBodySchema = z.object({
  matchId: z.string().uuid('matchId inválido.'),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(10),
  name: z.string().trim().min(1, 'Informe seu nome').max(80),
  sector: z.string().trim().min(1, 'Informe o setor').max(120),
  comment: z.string().trim().min(1, 'Escreva um comentário').max(280)
})

export const updateTagBodySchema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome').max(80),
  sector: z.string().trim().min(1, 'Informe o setor').max(120),
  comment: z.string().trim().min(1, 'Escreva um comentário').max(280)
})
