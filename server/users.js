/**
 * Nevrossa Health AI — User store (Postgres)
 *
 * Accounts live in the `users` table. Passwords are stored as scrypt hashes.
 * Demo accounts are created by `npm run db:seed`.
 */

import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword } from './auth.js';
import { pool, queryOne } from './db.js';

/** A hash compared against when the email is unknown, so timing does not leak account existence. */
let dummyHash = null;
function getDummyHash() {
  if (!dummyHash) dummyHash = hashPassword(randomUUID());
  return dummyHash;
}

/** Look up a user by email (case-insensitive). */
export async function findUserByEmail(email) {
  if (typeof email !== 'string') return null;
  return queryOne('SELECT * FROM users WHERE lower(email) = lower($1)', [email.trim()]);
}

/**
 * Verify an email/password pair.
 * Returns the user record on success, otherwise null. Callers must not
 * distinguish "unknown email" from "wrong password" in their responses.
 */
export async function verifyCredentials(email, password) {
  const user = await findUserByEmail(email);
  if (!user) {
    verifyPassword(String(password ?? ''), getDummyHash());
    return null;
  }
  if (!verifyPassword(String(password ?? ''), user.password_hash)) return null;
  return user;
}

/** The account used by demo mode (the seeded doctor), or null if not seeded. */
export async function getDemoUser() {
  const email = (process.env.DEMO_EMAIL || 'clinician@nevrossa.demo').trim();
  const user = await findUserByEmail(email);
  if (user) return user;
  return queryOne("SELECT * FROM users WHERE role = 'Doctor' ORDER BY created_at ASC LIMIT 1");
}

/** Roles a self-service sign-up may pick. Admin is never self-service. */
export const SIGNUP_ROLES = ['Doctor', 'Billing Staff', 'Practice Admin'];

/** Every role that exists on the platform, including the privileged Admin role. */
export const ALL_ROLES = [...SIGNUP_ROLES, 'Patient', 'Admin'];

export const USER_STATUSES = ['Active', 'Suspended'];

const ROLE_BADGES = {
  Doctor: 'Clinician',
  'Billing Staff': 'RCM Admin',
  'Practice Admin': 'Practice Admin',
  Patient: 'Insured Member',
  Admin: 'Platform Admin',
};

/** The account used by the admin demo, or null if it has not been seeded. */
export async function getDemoAdmin() {
  const email = (process.env.DEMO_ADMIN_EMAIL || 'admin@nevrossa.demo').trim();
  return findUserByEmail(email);
}

function initialsFromName(name) {
  const parts = String(name)
    .replace(/[^A-Za-z\s'-]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Create an account.
 * Returns `{ user }` on success or `{ error }` for a duplicate email.
 * The caller is responsible for validating field formats and length.
 */
export async function createUser({
  name,
  email,
  password,
  role,
  practiceName = null,
  allowAdmin = false,
}) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const trimmedName = String(name).trim();
  const allowedRoles = allowAdmin ? ALL_ROLES : SIGNUP_ROLES;
  const effectiveRole = allowedRoles.includes(role) ? role : SIGNUP_ROLES[0];
  const trimmedPractice =
    typeof practiceName === 'string' && practiceName.trim() ? practiceName.trim() : null;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO users
         (email, password_hash, name, role, role_badge, avatar_initials, practice_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        normalizedEmail,
        hashPassword(password),
        trimmedName,
        effectiveRole,
        ROLE_BADGES[effectiveRole] || 'Trial account',
        initialsFromName(trimmedName),
        trimmedPractice,
      ]
    );
    const user = rows[0];

    // A Patient account owns exactly one patient record, which scopes every
    // read and write to that account.
    if (effectiveRole === 'Patient') {
      const mrn = `#NV-${user.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
      await client.query(
        `INSERT INTO patients (user_id, full_name, email, mrn, plan)
         VALUES ($1, $2, $3, $4, $5)`,
        [user.id, trimmedName, normalizedEmail, mrn, 'Self-pay (no plan on file)']
      );
    }

    await client.query('COMMIT');
    return { user };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    // 23505 = unique_violation on the case-insensitive email index.
    if (err.code === '23505') {
      return { error: 'An account with this email already exists.' };
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Strip secrets before sending a user to the client. */
export function publicUser(user, { demo = false } = {}) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleBadge: user.role_badge,
    avatarInitials: user.avatar_initials,
    practiceName: user.practice_name || null,
    status: user.status || 'Active',
    demo: Boolean(demo),
  };
}

/** Look up a user by id. Returns the raw row (contains the password hash). */
export async function findUserById(id) {
  return queryOne('SELECT * FROM users WHERE id = $1', [id]);
}

/**
 * Paginated user list for the admin panel.
 * Returns `{ rows, total }`; `rows` never contain password hashes.
 */
export async function listUsers({ search = '', role = '', status = '', page = 1, pageSize = 10 } = {}) {
  const where = [];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length})`);
  }
  if (role) {
    params.push(role);
    where.push(`role = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`COALESCE(status, 'Active') = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await queryOne(`SELECT count(*)::int AS total FROM users ${whereSql}`, params);

  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await pool.query(
    `SELECT id, name, email, role, role_badge, avatar_initials,
            COALESCE(status, 'Active') AS status, created_at, updated_at
       FROM users
       ${whereSql}
      ORDER BY created_at DESC, name ASC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return { rows, total: count?.total || 0 };
}

/**
 * Update a user's editable profile fields.
 * `role` must be one of ALL_ROLES; unknown fields are ignored by the caller.
 */
export async function updateUserRecord(id, { name, role }) {
  const sets = [];
  const params = [];

  if (typeof name === 'string' && name.trim()) {
    params.push(name.trim());
    sets.push(`name = $${params.length}`);
    params.push(initialsFromName(name.trim()));
    sets.push(`avatar_initials = $${params.length}`);
  }
  if (ALL_ROLES.includes(role)) {
    params.push(role);
    sets.push(`role = $${params.length}`);
    params.push(ROLE_BADGES[role] || 'Trial account');
    sets.push(`role_badge = $${params.length}`);
  }

  if (sets.length === 0) return findUserById(id);

  params.push(id);
  return queryOne(
    `UPDATE users SET ${sets.join(', ')}, updated_at = now()
      WHERE id = $${params.length}
      RETURNING *`,
    params
  );
}

/** Activate or suspend an account. Returns the updated row, or null. */
export async function setUserStatus(id, status) {
  if (!USER_STATUSES.includes(status)) return null;
  return queryOne(
    'UPDATE users SET status = $1, updated_at = now() WHERE id = $2 RETURNING *',
    [status, id]
  );
}

/** Replace a user's password with a fresh hash. Returns the updated row, or null. */
export async function setUserPassword(id, password) {
  return queryOne(
    'UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2 RETURNING *',
    [hashPassword(password), id]
  );
}
