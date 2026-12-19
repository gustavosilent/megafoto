import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite')

test('additive rollout, expiration, atomic claim, replay, owner conflict and removal', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE matches(id uuid PRIMARY KEY);
      CREATE TABLE tags(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), match_id uuid REFERENCES matches(id),
        owner_token text, name text NOT NULL, sector text NOT NULL, comment text NOT NULL, x real, y real);`)
    const guide = readFileSync('docs/ROLLOUT.md', 'utf8')
    for (const [, sql] of guide.matchAll(/```sql\n([\s\S]+?)\n```/g)) {
      for (const statement of sql.split(';').filter(s => s.trim())) await db.exec(statement)
    }
    await db.exec(guide.match(/ALTER TABLE tags ADD COLUMN IF NOT EXISTS passport_digest text;/)[0])
    const matchId = crypto.randomUUID()
    await db.query('INSERT INTO matches VALUES ($1)', [matchId])
    await db.query(`INSERT INTO invitations VALUES ('first',$1,'sender',0.5,0.2,'pending',100,null),
      ('second',$1,'sender',0.5,0.2,'pending',100,null)`, [matchId])
    const source = readFileSync('server/utils/invitations.ts', 'utf8')
    const template = source.split('await db.execute(sql`')[1].split('`')[0]
    const claim = async (hash, owner, now) => {
      const fields = { hash, owner, now, 'data.matchId': matchId, 'digest(owner)': owner,
        'data.name': 'Fixture', 'data.sector': 'Central', 'data.comment': '', 'data.x': .5, 'data.y': .2 }
      const params = []
      const sql = template.replace(/\$\{([^}]+)\}/g, (_, field) => {
        assert.ok(field in fields)
        return '$' + params.push(fields[field])
      })
      return (await db.query(sql, params)).rows
    }
    assert.equal((await claim('first', 'sender', 10)).length, 0)
    assert.equal((await claim('first', 'other', 100)).length, 0)
    const [tag] = await claim('first', 'other', 50)
    assert.ok(tag.id)
    const digest = s => createHash('sha256').update(s).digest('hex')
    for (let i = 0; i < 2; i++) {
      await db.query("INSERT INTO challenge_badges VALUES ($1,'rev','flag',$2) ON CONFLICT DO NOTHING",
        [matchId, digest(matchId + ':other')])
      await db.query('INSERT INTO story_reactions VALUES ($1,$2) ON CONFLICT DO NOTHING', [tag.id, digest(tag.id + 'other')])
    }
    const result = await db.query(`SELECT count(*)::int AS total,
      bool_or(r.actor = encode(sha256(convert_to(t.id::text || $1, 'UTF8')), 'hex')) AS liked
      FROM tags t JOIN challenge_badges b ON b.match_id = t.match_id AND
        b.owner_digest = encode(sha256(convert_to(t.match_id::text || ':' || t.owner_token,'UTF8')), 'hex')
      JOIN story_reactions r ON r.tag_id = t.id`, ['other'])
    assert.deepEqual(result.rows, [{ total: 1, liked: true }])
    assert.equal((await claim('first', 'third', 50)).length, 0)
    assert.equal((await claim('second', 'other', 50)).length, 0)
    assert.equal((await db.query("SELECT state FROM invitations WHERE digest='second'")).rows[0].state, 'pending')
    await db.query('DELETE FROM tags WHERE id = $1', [tag.id])
    assert.equal((await claim('first', 'third', 50)).length, 0)
    assert.equal((await claim('second', 'other', 50)).length, 1)
  } finally { await db.close() }
})

test('consolidated migration SQL is idempotent and supports all product queries', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE matches(id uuid PRIMARY KEY);
      CREATE TABLE tags(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), match_id uuid REFERENCES matches(id),
        owner_token text, name text NOT NULL, sector text NOT NULL, comment text NOT NULL, x real, y real);`)
    const raw = readFileSync('drizzle/0001_product_evolution.sql', 'utf8')
    const statements = raw
      .replace(/--.*$/gm, '')
      .split(';')
      .map(s => s.trim())
      .filter(Boolean)
    assert.ok(statements.length >= 10)
    // Run twice to guarantee full idempotency on repeated execution.
    for (let pass = 0; pass < 2; pass++) {
      for (const statement of statements) {
        await db.exec(statement)
      }
    }
    const cols = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'tags'`)
    const colNames = cols.rows.map(r => r.column_name)
    for (const expected of ['reported', 'passport_digest', 'story']) {
      assert.ok(colNames.includes(expected), 'missing column ' + expected)
    }
    const idxs = await db.query(`SELECT indexname FROM pg_indexes WHERE tablename IN ('tags','invitations','story_reactions','challenge_badges')`)
    const idxNames = idxs.rows.map(r => r.indexname)
    for (const expected of [
      'tags_one_owner_idx',
      'tags_passport_digest_idx',
      'tags_match_story_idx',
      'invitations_match_id_idx',
      'invitations_tag_id_idx',
      'story_actor_idx',
      'challenge_badge_idx'
    ]) {
      assert.ok(idxNames.includes(expected), 'missing index ' + expected)
    }
    const matchId = crypto.randomUUID()
    await db.query('INSERT INTO matches VALUES ($1)', [matchId])
    const tagRow = (await db.query(
      `INSERT INTO tags (match_id, owner_token, name, sector, comment, x, y, passport_digest, story)
       VALUES ($1, 'owner-1', 'Torcedor', 'SETOR CENTRAL', 'Dá-lhe!', 0.5, 0.2, 'pass-hash', 'Torcida')
       RETURNING id`,
      [matchId]
    )).rows[0]
    await db.query(
      `INSERT INTO invitations (digest, match_id, sender, x, y, state, expires, tag_id)
       VALUES ('inv-1', $1, 'sender-1', 0.5, 0.2, 'claimed', 999999999, $2)`,
      [matchId, tagRow.id]
    )
    await db.query(`INSERT INTO story_reactions (tag_id, actor) VALUES ($1, 'actor-1')`, [tagRow.id])
    await db.query(
      `INSERT INTO challenge_badges (match_id, revision, challenge_id, owner_digest)
       VALUES ($1, '/tiles|1000|400', 'flag', 'owner-digest')`,
      [matchId]
    )
    const count = await db.query(
      `SELECT count(*)::int AS total FROM tags t
       JOIN invitations i ON i.tag_id = t.id
       JOIN story_reactions r ON r.tag_id = t.id
       JOIN challenge_badges b ON b.match_id = t.match_id`
    )
    assert.equal(count.rows[0].total, 1)
  } finally { await db.close() }
})

test('passport accounts migration (0002) is idempotent and enforces active email uniqueness and unified ownership', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE matches(id uuid PRIMARY KEY);
      CREATE TABLE tags(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), match_id uuid REFERENCES matches(id),
        owner_token text, name text NOT NULL, sector text NOT NULL, comment text NOT NULL, x real, y real);`)
    const execSqlFile = async (filePath) => {
      const raw = readFileSync(filePath, 'utf8')
      const statements = raw
        .replace(/--.*$/gm, '')
        .split(';')
        .map(s => s.trim())
        .filter(Boolean)
      for (const statement of statements) {
        await db.exec(statement)
      }
    }
    await execSqlFile('drizzle/0001_product_evolution.sql')
    // Run 0002 twice to verify idempotency
    await execSqlFile('drizzle/0002_passport_accounts.sql')
    await execSqlFile('drizzle/0002_passport_accounts.sql')

    const matchId = crypto.randomUUID()
    await db.query('INSERT INTO matches VALUES ($1)', [matchId])

    // Active account with email
    const p1 = (await db.query(
      `INSERT INTO passports (key_digest, display_name, recovery_email, email_verified_at, status)
       VALUES ('key-1', 'Gustavo', 'torcedor@gremio.test', now(), 'active')
       RETURNING id`
    )).rows[0]

    // Second active account with same email must fail partial unique index
    await assert.rejects(
      db.query(
        `INSERT INTO passports (key_digest, display_name, recovery_email, status)
         VALUES ('key-2', 'Outro', 'torcedor@gremio.test', 'active')`
      )
    )

    // Deactivating p1 allows reusing email on a new active account
    await db.query(`UPDATE passports SET status = 'deactivated', deactivated_at = now() WHERE id = $1`, [p1.id])
    const p2 = (await db.query(
      `INSERT INTO passports (key_digest, display_name, recovery_email, status)
       VALUES ('key-2', 'Novo', 'torcedor@gremio.test', 'active')
       RETURNING id`
    )).rows[0]

    await db.query(
      `INSERT INTO passport_sessions (token_digest, passport_id, expires_at)
       VALUES ('sess-1', $1, now() + interval '1 day')`,
      [p2.id]
    )
    await db.query(
      `INSERT INTO passport_magic_links (token_digest, passport_id, purpose, target_email, expires_at)
       VALUES ('ml-1', $1, 'login', 'torcedor@gremio.test', now() + interval '15 minutes')`,
      [p2.id]
    )
    const tagRow = (await db.query(
      `INSERT INTO tags (match_id, owner_token, name, sector, comment, x, y, passport_id, passport_digest)
       VALUES ($1, 'dev-1', 'Novo', 'Central', 'Dale', 0.5, 0.2, $2, 'key-2')
       RETURNING id`,
      [matchId, p2.id]
    )).rows[0]
    await db.query(
      `INSERT INTO story_reactions (tag_id, actor, passport_id) VALUES ($1, 'act-1', $2)`,
      [tagRow.id, p2.id]
    )
    await db.query(
      `INSERT INTO challenge_badges (match_id, revision, challenge_id, owner_digest, passport_id)
       VALUES ($1, 'rev', 'flag', 'own-1', $2)`,
      [matchId, p2.id]
    )
    const summary = await db.query(
      `SELECT count(DISTINCT t.id)::int AS tags, count(DISTINCT r.tag_id)::int AS likes, count(DISTINCT b.challenge_id)::int AS badges
       FROM passports p
       JOIN tags t ON t.passport_id = p.id
       JOIN story_reactions r ON r.passport_id = p.id
       JOIN challenge_badges b ON b.passport_id = p.id
       WHERE p.id = $1`,
      [p2.id]
    )
    assert.deepEqual(summary.rows[0], { tags: 1, likes: 1, badges: 1 })

    // Backfill legacy challenge_badges (passport_id IS NULL) via tag owner_token digest
    await db.query(
      `INSERT INTO challenge_badges (match_id, revision, challenge_id, owner_digest, passport_id)
       VALUES ($1::uuid, 'rev', 'legacy-target', encode(sha256(convert_to($1::text || ':dev-1', 'UTF8')), 'hex'), NULL)`,
      [matchId]
    )
    await db.query(
      `UPDATE challenge_badges b
       SET passport_id = t.passport_id
       FROM tags t
       WHERE b.passport_id IS NULL
         AND t.passport_id IS NOT NULL
         AND t.owner_token IS NOT NULL
         AND b.match_id = t.match_id
         AND b.owner_digest = encode(sha256(convert_to(t.match_id::text || ':' || t.owner_token, 'UTF8')), 'hex')`
    )
    const backfilled = await db.query(
      `SELECT passport_id FROM challenge_badges WHERE challenge_id = 'legacy-target'`
    )
    assert.equal(backfilled.rows[0]?.passport_id, p2.id)
  } finally { await db.close() }
})
