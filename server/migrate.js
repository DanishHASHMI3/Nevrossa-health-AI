/**
 * Nevrossa Health AI — Migration runner
 *
 * Applies every *.sql file in server/migrations in filename order, exactly once,
 * inside a transaction. Safe to re-run: already-applied files are skipped.
 *
 * Usage: npm run db:migrate
 */

import './env.js';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, closePool } from './db.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
// Arbitrary, stable lock id so two migrate runs cannot interleave.
const ADVISORY_LOCK_ID = 7249113;

async function migrate() {
  const client = await pool.connect();
  let locked = false;

  try {
    await client.query('BEGIN');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    await client.query('COMMIT');

    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
    locked = true;

    const files = (await readdir(MIGRATIONS_DIR))
      .filter((file) => file.endsWith('.sql'))
      .sort();

    let appliedCount = 0;

    for (const file of files) {
      const already = await client.query('SELECT 1 FROM schema_migrations WHERE filename = $1', [
        file,
      ]);
      if (already.rowCount > 0) {
        console.log(`skip   ${file}`);
        continue;
      }

      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`, { cause: err });
      }

      appliedCount += 1;
      console.log(`apply  ${file}`);
    }

    console.log(
      appliedCount === 0
        ? 'Database is up to date. No migrations applied.'
        : `Applied ${appliedCount} migration(s).`
    );
  } finally {
    if (locked) {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]).catch(() => {});
    }
    client.release();
    await closePool();
  }
}

migrate().catch((err) => {
  console.error(`Migration failed: ${err.message}`);
  process.exitCode = 1;
});
