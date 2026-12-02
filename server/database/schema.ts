import { index, integer, pgTable, real, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    name: text('name').notNull(),
    sector: text('sector').notNull(),
    comment: text('comment').notNull(),
    owner_token: text('owner_token'),
    created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index('tags_xy_idx').on(table.x, table.y),
    index('tags_created_at_idx').on(table.created_at)
  ]
)

export const siteStats = pgTable('site_stats', {
  key: text('key').primaryKey(),
  visitors: integer('visitors').notNull().default(0),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
})

export type TagRecord = typeof tags.$inferSelect
export type NewTagRecord = typeof tags.$inferInsert
export type SiteStatsRecord = typeof siteStats.$inferSelect
