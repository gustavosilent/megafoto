-- Additive PostgreSQL / Neon migration for Passaporte Tricolor accounts, sessions, Magic Link and ownership unification
-- Prerequisite: drizzle/0001_product_evolution.sql already applied.
--
-- IMPORTANT:
-- 1) Execute statements OUTSIDE a BEGIN ... COMMIT transaction block because
--    CREATE INDEX CONCURRENTLY cannot run inside a transaction.
-- 2) Do NOT run against production without testing on a staging/disposable copy first.
-- 3) Legacy rows with tags.passport_digest are lazily migrated into passports on next login or cookie access.

CREATE TABLE IF NOT EXISTS passports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_digest text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  auto_fill_name boolean NOT NULL DEFAULT true,
  recovery_email text,
  email_verified_at timestamptz,
  status text NOT NULL DEFAULT 'active',
  deactivated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS passports_key_digest_idx
  ON passports (key_digest);

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS passports_active_email_idx
  ON passports (recovery_email)
  WHERE recovery_email IS NOT NULL AND status = 'active';

CREATE TABLE IF NOT EXISTS passport_sessions (
  token_digest text PRIMARY KEY,
  passport_id uuid NOT NULL REFERENCES passports(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX CONCURRENTLY IF NOT EXISTS passport_sessions_passport_idx
  ON passport_sessions (passport_id);

CREATE TABLE IF NOT EXISTS passport_magic_links (
  token_digest text PRIMARY KEY,
  passport_id uuid NOT NULL REFERENCES passports(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  target_email text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX CONCURRENTLY IF NOT EXISTS passport_magic_links_passport_idx
  ON passport_magic_links (passport_id);

ALTER TABLE tags ADD COLUMN IF NOT EXISTS passport_id uuid REFERENCES passports(id) ON DELETE SET NULL;
ALTER TABLE story_reactions ADD COLUMN IF NOT EXISTS passport_id uuid REFERENCES passports(id) ON DELETE SET NULL;
ALTER TABLE challenge_badges ADD COLUMN IF NOT EXISTS passport_id uuid REFERENCES passports(id) ON DELETE SET NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS tags_passport_id_idx
  ON tags (passport_id) WHERE passport_id IS NOT NULL;

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS tags_one_passport_idx
  ON tags (match_id, passport_id) WHERE passport_id IS NOT NULL;

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS challenge_badge_passport_idx
  ON challenge_badges (match_id, revision, passport_id, challenge_id)
  WHERE passport_id IS NOT NULL;

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS story_passport_idx
  ON story_reactions (tag_id, passport_id)
  WHERE passport_id IS NOT NULL;

-- Post-migration verification:
--   SELECT indexrelid::regclass AS index_name, indisvalid
--   FROM pg_index
--   WHERE indexrelid::regclass::text IN (
--     'passports_key_digest_idx',
--     'passports_active_email_idx',
--     'passport_sessions_passport_idx',
--     'passport_magic_links_passport_idx',
--     'tags_passport_id_idx',
--     'tags_one_passport_idx',
--     'challenge_badge_passport_idx',
--     'story_passport_idx'
--   );
--
-- Non-destructive rollback guidance:
--   Roll back application routes/UI first. Keep the additive tables, columns and indexes intact.
