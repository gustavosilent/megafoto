import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    match_date: timestamp('match_date', { withTimezone: true }),
    is_published: boolean('is_published').notNull().default(true),
    is_featured: boolean('is_featured').notNull().default(false),
    tiles_base_url: text('tiles_base_url').notNull(),
    preview_image_url: text('preview_image_url'),
    image_width: integer('image_width').notNull(),
    image_height: integer('image_height').notNull(),
    tile_size: integer('tile_size').notNull().default(256),
    wrap_horizontal: boolean('wrap_horizontal').notNull().default(true),
    home_team: text('home_team').notNull(),
    home_score: text('home_score').notNull(),
    away_team: text('away_team').notNull(),
    away_score: text('away_score').notNull(),
    match_minute: text('match_minute').notNull(),
    venue: text('venue').notNull(),
    competition: text('competition').notNull().default(''),
    splash_title: text('splash_title'),
    header_right_title: text('header_right_title'),
    header_right_sub: text('header_right_sub'),
    poster_venue: text('poster_venue'),
    seo_title: text('seo_title'),
    seo_description: text('seo_description'),
    sectors_json: text('sectors_json').notNull().default('[]'),
    text_overrides_json: text('text_overrides_json').notNull().default('{}'),
    visitors: integer('visitors').notNull().default(0),
    created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('matches_slug_unique_idx').on(table.slug),
    index('matches_feed_idx').on(
      table.is_published,
      table.is_featured,
      table.match_date,
      table.created_at
    )
  ]
)

export const passports = pgTable(
  'passports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    keyDigest: text('key_digest').notNull(),
    displayName: text('display_name').notNull().default(''),
    autoFillName: boolean('auto_fill_name').notNull().default(true),
    recoveryEmail: text('recovery_email'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    status: text('status').notNull().default('active'),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex('passports_key_digest_idx').on(table.keyDigest),
    uniqueIndex('passports_active_email_idx')
      .on(table.recoveryEmail)
      .where(sql`${table.recoveryEmail} IS NOT NULL AND ${table.status} = 'active'`)
  ]
)

export const passportSessions = pgTable(
  'passport_sessions',
  {
    tokenDigest: text('token_digest').primaryKey(),
    passportId: uuid('passport_id')
      .notNull()
      .references(() => passports.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index('passport_sessions_passport_idx').on(table.passportId)]
)

export const passportMagicLinks = pgTable(
  'passport_magic_links',
  {
    tokenDigest: text('token_digest').primaryKey(),
    passportId: uuid('passport_id')
      .notNull()
      .references(() => passports.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    targetEmail: text('target_email').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index('passport_magic_links_passport_idx').on(table.passportId)]
)

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    match_id: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    x: real('x').notNull(),
    y: real('y').notNull(),
    name: text('name').notNull(),
    sector: text('sector').notNull(),
    comment: text('comment').notNull(),
    owner_token: text('owner_token'),
    story: text('story'),
    passport: text('passport_digest'),
    passportId: uuid('passport_id').references(() => passports.id, { onDelete: 'set null' }),
    reported: boolean('reported').notNull().default(false),
    created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index('tags_match_created_idx').on(table.match_id, table.created_at),
    index('tags_match_xy_idx').on(table.match_id, table.x, table.y),
    uniqueIndex('tags_one_owner_idx').on(table.match_id, table.owner_token),
    index('tags_match_owner_idx').on(table.match_id, table.owner_token),
    index('tags_created_at_idx').on(table.created_at),
    index('tags_passport_id_idx').on(table.passportId),
    uniqueIndex('tags_one_passport_idx')
      .on(table.match_id, table.passportId)
      .where(sql`${table.passportId} IS NOT NULL`)
  ]
)

export const siteStats = pgTable('site_stats', {
  key: text('key').primaryKey(),
  visitors: integer('visitors').notNull().default(0),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
})

export const siteConfig = pgTable('site_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
})

export type MatchRecord = typeof matches.$inferSelect
export type NewMatchRecord = typeof matches.$inferInsert
export type TagRecord = typeof tags.$inferSelect
export type NewTagRecord = typeof tags.$inferInsert
export type SiteStatsRecord = typeof siteStats.$inferSelect

export const invitations = pgTable('invitations', {
  digest: text('digest').primaryKey(),
  matchId: uuid('match_id').notNull().references(() => matches.id, { onDelete: 'cascade' }),
  sender: text('sender').notNull(),
  x: real('x').notNull(),
  y: real('y').notNull(),
  state: text('state').notNull(),
  expires: integer('expires').notNull(),
  tagId: uuid('tag_id').references(() => tags.id, { onDelete: 'set null' })
})

export const reactions = pgTable('story_reactions', {
  tagId: uuid('tag_id').notNull().references(() => tags.id, { onDelete: 'cascade' }),
  actor: text('actor').notNull(),
  passportId: uuid('passport_id').references(() => passports.id, { onDelete: 'set null' })
}, table => [
  uniqueIndex('story_actor_idx').on(table.tagId, table.actor),
  uniqueIndex('story_passport_idx')
    .on(table.tagId, table.passportId)
    .where(sql`${table.passportId} IS NOT NULL`)
])

export const challengeBadges = pgTable('challenge_badges', {
  matchId: uuid('match_id').notNull().references(() => matches.id, { onDelete: 'cascade' }),
  revision: text('revision').notNull(),
  challengeId: text('challenge_id').notNull(),
  owner: text('owner_digest').notNull(),
  passportId: uuid('passport_id').references(() => passports.id, { onDelete: 'set null' })
}, table => [
  uniqueIndex('challenge_badge_idx').on(table.matchId, table.revision, table.owner, table.challengeId),
  uniqueIndex('challenge_badge_passport_idx')
    .on(table.matchId, table.revision, table.passportId, table.challengeId)
    .where(sql`${table.passportId} IS NOT NULL`)
])
