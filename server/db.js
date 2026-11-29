/**
 * Nevrossa Health AI — Postgres connection pool (Neon)
 *
 * The connection string is read from DATABASE_URL. It is never logged,
 * returned to the browser, or written to disk by this module.
 */

import './env.js';
import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'DATABASE_URL is not set. Copy .env.example to .env and add the Postgres connection ' +
      'string for your Neon database, then run "npm run db:migrate".'
  );
}

export const pool = new Pool({
  connectionString,
  // Neon requires TLS. Verify the server certificate.
  ssl: { rejectUnauthorized: true },
  max: Number(process.env.PGPOOL_MAX) || 5,
  idleTimeoutMillis: 30_000,
  // Neon suspends idle compute; allow time for the first connection to wake it.
  connectionTimeoutMillis: 30_000,
  keepAlive: true,
});

pool.on('error', (err) => {
  // Idle client errors must not crash the process.
  console.error(JSON.stringify({ event: 'db_pool_error', message: err.message }));
});

/** Run a parameterized query. Never build SQL with string concatenation. */
export function query(text, params) {
  return pool.query(text, params);
}

/** Single-row helper. Returns the row or null. */
export async function queryOne(text, params) {
  const { rows } = await pool.query(text, params);
  return rows[0] || null;
}

/** Verify the database is reachable. Throws if it is not. */
export async function checkConnection() {
  await pool.query('SELECT 1');
  return true;
}

/** Close the pool (used by scripts so the process can exit cleanly). */
export function closePool() {
  return pool.end();
}
