# Local evolution rollout notes

No SQL was applied. Test on a disposable copy before any rollout. Keep code and schema rollback independent.

## Consolidated migration SQL

For a single-file PostgreSQL / Neon rollout covering all additive changes from M1c through M7 (`tags.reported`, `tags.passport_digest`, `tags.story`, `tags_one_owner_idx`, `invitations`, `story_reactions`, `challenge_badges` and supporting indexes), use [`drizzle/0001_product_evolution.sql`](../drizzle/0001_product_evolution.sql). Run the duplicate `owner_token` check first and execute outside a `BEGIN ... COMMIT` transaction block so `CREATE INDEX CONCURRENTLY` succeeds.

## M1c

Check existing duplicate groups without exporting tokens. Pause if the second query returns rows and review with the data owner. Do not merge or delete presences automatically. Run the concurrent index outside a transaction.

```sql
ALTER TABLE tags ADD COLUMN IF NOT EXISTS reported boolean NOT NULL DEFAULT false;
SELECT count(*) FROM tags WHERE owner_token IS NOT NULL GROUP BY match_id, owner_token HAVING count(*) > 1;
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS tags_one_owner_idx ON tags (match_id, owner_token);
```

Check index validity before enabling new writers. The default backfills report state. Empty comments use the existing non-null column. Deploy API and admin readers before the form. Verify a report, competing creates, and owner deletion. Roll back UI before server. Keep the additive field and unique index, preserve reports and retain empty-comment support for existing rows. Local JSON treats absent report flags as false.

## M2b

After M1c, provision this empty table in a disposable database first. No historical invitation backfill. Verify competing claims, deletion, expiry and retries before enabling creation. Keep the token resolver during rollback, disable new creation, retain claimed links internally and review expiry and retention before removing records. Only the fragment contains the bearer secret. Do not log request bodies.

```sql
CREATE TABLE IF NOT EXISTS invitations (
  digest text PRIMARY KEY, match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender text NOT NULL, x real NOT NULL, y real NOT NULL, state text NOT NULL,
  expires integer NOT NULL, tag_id uuid REFERENCES tags(id) ON DELETE SET NULL
);
```

## M5a

`ALTER TABLE tags ADD COLUMN IF NOT EXISTS passport_digest text;` before deploying readers. No backfill. Historical owners may link deliberately. Only the digest persists server-side. The generated recovery code is a bearer credential. Require HTTPS, no body logging and no caching. Roll back linking and UI first and retain the digest column. Deletion removes the linked presence automatically.

## M5b

The hunt is optional sector JSON with no data backfill. Stories require the following additive changes before deploying code. Existing tags have no editorial authorization.

```sql
ALTER TABLE tags ADD COLUMN IF NOT EXISTS story text;
CREATE TABLE IF NOT EXISTS story_reactions (
  tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  actor text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS story_actor_idx ON story_reactions(tag_id, actor);
```

Test offer, review, withdrawal, report, edit and deletion on a copy. No historical content should be auto-approved. Publish only after moderation sign-off. Roll back by hiding list and disabling approval/reactions, retaining withdrawal and reports. Keep additive fields. No external notification or publishing task exists.

## M6 refinement

No new schema or backfill. M5 prerequisites still apply. Roll out the match readers before enabling multi-target editing. Existing sector challenge objects remain readable. Saving from the new editor stores the ordered list in the first sector's challenges array within existing sectors_json. Public responses filter drafts and stale revisions and expose the first playable entry in the legacy challenge field. Keep a configuration snapshot before editing. A rollback to a single-target server ignores arrays. Disable editing there to prevent overwrites and restore the old configuration or project the first approved active target into the legacy field before rollback. Do not copy drafts into the legacy field.

The authenticated recovery action returns a bearer credential only on explicit request with a valid linked session. Keep responses private and uncached, exclude request and response bodies from logs, and use HTTPS. Roll back the recovery UI and action together. Existing digests and codes remain valid.

## Public challenge badges

Apply the additive table on an isolated copy before enabling the engagement reader and challenge verification. Match deletion cascades. The owner digest is scoped to the match. Do not retain guesses or log request bodies.

```sql
CREATE TABLE IF NOT EXISTS challenge_badges (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  revision text NOT NULL,
  challenge_id text NOT NULL,
  owner_digest text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS challenge_badge_idx
  ON challenge_badges(match_id, revision, owner_digest, challenge_id);
```

No historical backfill from untrusted browser flags. Verify duplicate submissions, owner isolation, publication filtering and deletion before rollout. Roll back the client and endpoints together, retaining the additive table. A badge can precede a pin. Deleting a pin removes its public badge display. Adding a pin again with the same owner in that game restores the earned badges.

## Passaporte Tricolor accounts, Magic Link & ownership unification (`drizzle/0002_passport_accounts.sql`)

Prerequisite: `drizzle/0001_product_evolution.sql` must already be applied. Apply [`drizzle/0002_passport_accounts.sql`](../drizzle/0002_passport_accounts.sql) outside a `BEGIN ... COMMIT` block (it uses `CREATE INDEX CONCURRENTLY`) on a disposable/staging copy first, then verify `pg_index.indisvalid` for all 8 new indexes:

- `passports_key_digest_idx`
- `passports_active_email_idx` (partial unique index on `recovery_email` where `recovery_email IS NOT NULL AND status = 'active'`)
- `passport_sessions_passport_idx`
- `passport_magic_links_passport_idx`
- `tags_passport_id_idx`
- `tags_one_passport_idx`
- `challenge_badge_passport_idx`
- `story_passport_idx`

### Backfill / legacy migration
No destructive backfill is required. Existing rows carrying `tags.passport_digest` are **lazily migrated** into `passports` (and linked via `tags.passport_id`) the first time that key cookie or login code is presented.

### Environment variables
- `RESEND_API_KEY`: server-only Resend API key for Magic Link delivery (`POST https://api.resend.com/emails`).
- `RESEND_FROM_EMAIL`: verified sender address (e.g. `Passaporte Tricolor <noreply@yourdomain.com>`).
- In local JSON store mode (without `DATABASE_URL`) or when `G360_DISABLE_EXTERNAL_EMAIL=1`, emails are appended to `.data/dev-mail-outbox.json` instead of calling Resend.

### Rollback
Roll back application code and UI routes first (`/passaporte`, `/api/passport/*`, updated tag/story/challenge routes). Keep the additive tables (`passports`, `passport_sessions`, `passport_magic_links`) and nullable `passport_id` columns intact. Existing `tags.passport_digest` values remain untouched so older clients continue to recognize legacy stamps.
