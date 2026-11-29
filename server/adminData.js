/**
 * Nevrossa Health AI — Admin data access layer
 *
 * Every admin read/write goes through this module. Routes in server/admin.js
 * never talk to the database directly, so swapping these queries for another
 * source (or a different database) touches only this file.
 *
 * Callers are responsible for authorization; nothing here checks roles.
 */

import { pool, queryOne } from './db.js';

/** Normalize a pagination request into safe integers. */
export function readPaging({ page, pageSize } = {}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeSize = Math.min(100, Math.max(1, Number.parseInt(pageSize, 10) || 10));
  return { page: safePage, pageSize: safeSize };
}

function pagingClause(params, { page, pageSize }) {
  params.push(pageSize, (page - 1) * pageSize);
  return `LIMIT $${params.length - 1} OFFSET $${params.length}`;
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

/** Summary counts for the admin dashboard. */
export async function getOverview() {
  const [userCounts, claimCounts, appointmentCounts, chatSessions, recentAudit] =
    await Promise.all([
      queryOne(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE COALESCE(status, 'Active') = 'Active')::int AS active,
                count(*) FILTER (WHERE COALESCE(status, 'Active') = 'Suspended')::int AS suspended,
                count(*) FILTER (WHERE role = 'Admin')::int AS admins
           FROM users`
      ),
      queryOne(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status IN ('Processing', 'Submitted', 'Pending'))::int AS open,
                count(*) FILTER (WHERE status = 'Denied')::int AS denied,
                count(*) FILTER (WHERE status = 'Approved')::int AS approved
           FROM claims`
      ),
      queryOne(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE starts_at >= now())::int AS upcoming
           FROM appointments`
      ),
      queryOne('SELECT count(DISTINCT patient_id)::int AS sessions FROM chat_messages'),
      listAuditLog({ page: 1, pageSize: 5 }),
    ]);

  return {
    users: userCounts,
    claims: claimCounts,
    appointments: appointmentCounts,
    chatSessions: chatSessions?.sessions || 0,
    recentAudit: recentAudit.rows,
  };
}

/* ------------------------------------------------------------------ */
/* Claims                                                              */
/* ------------------------------------------------------------------ */

const CLAIM_STATUSES = ['Processing', 'Submitted', 'Pending', 'Approved', 'Denied', 'Paid'];

/** Paginated claims with the patient name resolved. */
export async function listClaims({ search = '', status = '', page, pageSize } = {}) {
  const where = [];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    const at = `$${params.length}`;
    where.push(`(c.claim_number ILIKE ${at} OR c.title ILIKE ${at} OR p.full_name ILIKE ${at})`);
  }
  if (status) {
    params.push(status);
    where.push(`c.status = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await queryOne(
    `SELECT count(*)::int AS total
       FROM claims c
       LEFT JOIN patients p ON p.id = c.patient_id
       ${whereSql}`,
    params
  );

  const { rows } = await pool.query(
    `SELECT c.id, c.claim_number, c.title, c.service_date, c.billed,
            c.insurance_paid, c.copay, c.status, c.icd, p.full_name AS patient_name
       FROM claims c
       LEFT JOIN patients p ON p.id = c.patient_id
       ${whereSql}
      ORDER BY c.service_date DESC, c.created_at DESC
      ${pagingClause(params, { page, pageSize })}`,
    params
  );

  return {
    total: count?.total || 0,
    rows: rows.map((row) => ({
      id: row.id,
      claimNumber: row.claim_number,
      title: row.title,
      patientName: row.patient_name || 'Patient record removed',
      serviceDate: row.service_date,
      billed: Number(row.billed),
      insurancePaid: Number(row.insurance_paid),
      copay: Number(row.copay),
      status: row.status,
      icd: row.icd,
    })),
    statuses: CLAIM_STATUSES,
  };
}

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */

export async function listAppointments({ search = '', status = '', mode = '', page, pageSize } = {}) {
  const where = [];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    const at = `$${params.length}`;
    where.push(`(a.provider ILIKE ${at} OR p.full_name ILIKE ${at} OR a.reason ILIKE ${at})`);
  }
  if (status) {
    params.push(status);
    where.push(`a.status = $${params.length}`);
  }
  if (mode) {
    params.push(mode);
    where.push(`a.mode = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await queryOne(
    `SELECT count(*)::int AS total
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       ${whereSql}`,
    params
  );

  const { rows } = await pool.query(
    `SELECT a.id, a.provider, a.starts_at, a.mode, a.status, a.reason,
            p.full_name AS patient_name
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       ${whereSql}
      ORDER BY a.starts_at DESC
      ${pagingClause(params, { page, pageSize })}`,
    params
  );

  return {
    total: count?.total || 0,
    rows: rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      patientName: row.patient_name || 'Patient record removed',
      startsAt: row.starts_at,
      mode: row.mode,
      status: row.status,
      reason: row.reason,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export async function listAuditLog({ search = '', action = '', page, pageSize } = {}) {
  const where = [];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    const at = `$${params.length}`;
    where.push(
      `(a.action ILIKE ${at} OR a.resource_type ILIKE ${at} OR u.name ILIKE ${at} OR u.email ILIKE ${at})`
    );
  }
  if (action) {
    params.push(action);
    where.push(`a.action = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await queryOne(
    `SELECT count(*)::int AS total
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.user_id
       ${whereSql}`,
    params
  );

  const { rows } = await pool.query(
    `SELECT a.id, a.created_at, a.action, a.resource_type, a.resource_id,
            a.user_role, a.ip_address, a.details, u.name AS user_name
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.user_id
       ${whereSql}
      ORDER BY a.created_at DESC
      ${pagingClause(params, { page, pageSize })}`,
    params
  );

  const actions = await pool.query(
    'SELECT DISTINCT action FROM audit_log ORDER BY action ASC'
  );

  return {
    total: count?.total || 0,
    rows: rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      userRole: row.user_role,
      userName: row.user_name || 'System',
      ipAddress: row.ip_address,
      details: row.details,
    })),
    actions: actions.rows.map((row) => row.action),
  };
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const SETTINGS_DEFAULTS = {
  clinicName: 'Nevrossa Clinical Suite',
  supportEmail: 'support@nevrossa.demo',
  timezone: 'America/New_York',
  sessionTimeoutMinutes: 120,
  requireMfaForAdmins: true,
  emailAlerts: true,
  alertDigest: 'daily',
  maintenanceMode: false,
};

/** Stored settings merged over the defaults, so new keys appear automatically. */
export async function getSettings() {
  const row = await queryOne('SELECT values, updated_at FROM admin_settings WHERE id = 1');
  return {
    values: { ...SETTINGS_DEFAULTS, ...(row?.values || {}) },
    updatedAt: row?.updated_at || null,
  };
}

/** Replace individual settings keys (values are validated by the route). */
export async function saveSettings(values, userId) {
  const row = await queryOne(
    `INSERT INTO admin_settings (id, values, updated_by, updated_at)
     VALUES (1, $1::jsonb, $2, now())
     ON CONFLICT (id) DO UPDATE
       SET values = admin_settings.values || $1::jsonb,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()
     RETURNING values, updated_at`,
    [JSON.stringify(values), userId || null]
  );
  return {
    values: { ...SETTINGS_DEFAULTS, ...(row?.values || {}) },
    updatedAt: row?.updated_at || null,
  };
}
