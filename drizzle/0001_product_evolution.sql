-- Consolidated additive PostgreSQL / Neon migration for Grêmio 360° product evolution (M1c–M7)
-- Target schema: server/database/schema.ts (diff from baseline 5ba9ffe)
--
-- IMPORTANT:
-- 1) Run the duplicate pre-check query BEFORE running this script:
--      SELECT match_id, count(*) AS duplicate_rows
--      FROM tags
--      WHERE owner_token IS NOT NULL
--      GROUP BY match_id, owner_token
--      HAVING count(*) > 1;
--    If any rows are returned, pause and resolve duplicates before creating tags_one_owner_idx.
-- 2) Execute statements OUTSIDE a BEGIN ... COMMIT transaction block because
--    CREATE INDEX CONCURRENTLY cannot run inside a transaction.
-- 3) Do NOT run against production without testing on a staging/disposable copy first.

ALTER TABLE tags ADD COLUMN IF NOT EXISTS reported boolean NOT NULL DEFAULT false;
ALTER TABLE tags ADD COLUMN IF NOT EXISTS passport_digest text;
ALTER TABLE tags ADD COLUMN IF NOT EXISTS story text;

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS tags_one_owner_idx
  ON tags (match_id, owner_token);
CREATE INDEX CONCURRENTLY IF NOT EXISTS tags_passport_digest_idx
  ON tags (passport_digest) WHERE passport_digest IS NOT NULL;
CREATE INDEX CONCURRENTLY IF NOT EXISTS tags_match_story_idx
  ON tags (match_id, story) WHERE story IS NOT NULL;

CREATE TABLE IF NOT EXISTS invitations (
  digest text PRIMARY KEY,
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender text NOT NULL,
  x real NOT NULL,
  y real NOT NULL,
  state text NOT NULL,
  expires integer NOT NULL,
  tag_id uuid REFERENCES tags(id) ON DELETE SET NULL
);
CREATE INDEX CONCURRENTLY IF NOT EXISTS invitations_match_id_idx
  ON invitations (match_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS invitations_tag_id_idx
  ON invitations (tag_id) WHERE tag_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS story_reactions (
  tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  actor text NOT NULL
);
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS story_actor_idx
  ON story_reactions (tag_id, actor);

CREATE TABLE IF NOT EXISTS challenge_badges (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  revision text NOT NULL,
  challenge_id text NOT NULL,
  owner_digest text NOT NULL
);
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS challenge_badge_idx
  ON challenge_badges (match_id, revision, owner_digest, challenge_id);

-- Post-migration verification (run manually after applying):
--   SELECT indexrelid::regclass AS index_name, indisvalid
--   FROM pg_index
--   WHERE indexrelid::regclass::text IN (
--     'tags_one_owner_idx',
--     'tags_passport_digest_idx',
--     'tags_match_story_idx',
--     'invitations_match_id_idx',
--     'invitations_tag_id_idx',
--     'story_actor_idx',
--     'challenge_badge_idx'
--   )
--
-- Non-destructive rollback guidance:
--   Roll back application UI and API routes first. Keep the additive columns, tables and
--   indexes intact until retention/backfill review is complete.
