/**
 * Nevrossa Health AI — Admin API
 *
 * Mounted at /api/admin behind the global session check. Every route below also
 * passes through `requireAdmin`, so a non-admin session receives 403 even if it
 * calls the API directly — hiding the menu item is never the only defence.
 *
 * All database access lives in server/adminData.js and server/users.js.
 */

import express from 'express';
import { randomBytes } from 'node:crypto';
import { recordAudit } from './audit.js';
import {
  getOverview,
  listClaims,
  listAppointments,
  listAuditLog,
  getSettings,
  saveSettings,
} from './adminData.js';
import {
  ALL_ROLES,
  USER_STATUSES,
  publicUser,
  createUser,
  findUserById,
  listUsers,
  updateUserRecord,
  setUserStatus,
  setUserPassword,
} from './users.js';

export const ADMIN_ROLE = 'Admin';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

/** Reject anything that is not an authenticated admin. */
export function requireAdmin(req, res, next) {
  if (!req.session || req.session.role !== ADMIN_ROLE) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  return next();
}

/** Strip the password hash and add the fields the admin table shows. */
function adminUser(user) {
  return { ...publicUser(user), createdAt: user.created_at, updatedAt: user.updated_at };
}

function pagePayload(result, paging) {
  return {
    rows: result.rows,
    total: result.total,
    page: paging.page,
    pageSize: paging.pageSize,
  };
}

const router = express.Router();

// Every /api/admin route is admin-only.
router.use(requireAdmin);

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

router.get(
  '/overview',
  asyncRoute(async (req, res) => {
    const overview = await getOverview();
    return res.json(overview);
  })
);

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

router.get(
  '/users',
  asyncRoute(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 10));
    const roles = ALL_ROLES;
    const statuses = USER_STATUSES;

    const { rows, total } = await listUsers({
      search: String(req.query.search || '').trim(),
      role: roles.includes(req.query.role) ? req.query.role : '',
      status: statuses.includes(req.query.status) ? req.query.status : '',
      page,
      pageSize,
    });

    return res.json({
      rows: rows.map(adminUser),
      total,
      page,
      pageSize,
      roles,
      statuses,
    });
  })
);

router.post(
  '/users',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = ALL_ROLES.includes(body.role) ? body.role : '';

    if (!name || name.length > 120) {
      return res.status(400).json({ error: 'Enter a name (up to 120 characters).' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'The initial password must be at least 8 characters.' });
    }
    if (!role) {
      return res.status(400).json({ error: `Choose a role: ${ALL_ROLES.join(', ')}.` });
    }

    const { user, error } = await createUser({ name, email, password, role, allowAdmin: true });
    if (!user) {
      return res.status(409).json({ error: error || 'Could not create the account.' });
    }

    await recordAudit(req, {
      action: 'admin.user_create',
      resourceType: 'user',
      resourceId: user.id,
      details: { role: user.role, email: user.email },
    });

    return res.status(201).json({ user: adminUser(user) });
  })
);

router.patch(
  '/users/:id',
  asyncRoute(async (req, res) => {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }

    const target = await findUserById(id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : undefined;
    const role = body.role;

    if (name !== undefined && (!name || name.length > 120)) {
      return res.status(400).json({ error: 'Enter a name (up to 120 characters).' });
    }
    if (role !== undefined && !ALL_ROLES.includes(role)) {
      return res.status(400).json({ error: `Choose a role: ${ALL_ROLES.join(', ')}.` });
    }
    if (name === undefined && role === undefined) {
      return res.status(400).json({ error: 'No changes were supplied.' });
    }
    // Guard rails: an admin cannot demote themselves out of the panel.
    if (id === req.session.sub && role && role !== ADMIN_ROLE) {
      return res.status(400).json({ error: 'You cannot change your own admin role.' });
    }

    const updated = await updateUserRecord(id, { name, role });
    if (!updated) return res.status(404).json({ error: 'User not found.' });

    await recordAudit(req, {
      action: 'admin.user_update',
      resourceType: 'user',
      resourceId: id,
      details: {
        ...(name !== undefined ? { name } : {}),
        ...(role !== undefined ? { role } : {}),
      },
    });

    return res.json({ user: adminUser(updated) });
  })
);

router.post(
  '/users/:id/status',
  asyncRoute(async (req, res) => {
    const { id } = req.params;
    const status = req.body?.status;

    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid user id.' });
    if (!USER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Status must be Active or Suspended.' });
    }
    if (id === req.session.sub && status === 'Suspended') {
      return res.status(400).json({ error: 'You cannot suspend your own account.' });
    }

    const target = await findUserById(id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const updated = await setUserStatus(id, status);
    if (!updated) return res.status(404).json({ error: 'User not found.' });

    await recordAudit(req, {
      action: status === 'Suspended' ? 'admin.user_suspend' : 'admin.user_reactivate',
      resourceType: 'user',
      resourceId: id,
      details: { email: updated.email, role: updated.role, status },
    });

    return res.json({ user: adminUser(updated) });
  })
);

router.post(
  '/users/:id/reset-password',
  asyncRoute(async (req, res) => {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid user id.' });

    const target = await findUserById(id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    // A temporary password is generated server-side and shown once to the admin.
    const suggested = typeof req.body?.password === 'string' ? req.body.password : '';
    if (suggested && suggested.length < 8) {
      return res.status(400).json({ error: 'The new password must be at least 8 characters.' });
    }
    const temporaryPassword = suggested || `Nv-${randomBytes(6).toString('base64url')}`;

    const updated = await setUserPassword(id, temporaryPassword);
    if (!updated) return res.status(404).json({ error: 'User not found.' });

    // The audit record never stores the password.
    await recordAudit(req, {
      action: 'admin.password_reset',
      resourceType: 'user',
      resourceId: id,
      details: { email: updated.email, role: updated.role },
    });

    return res.json({
      user: adminUser(updated),
      temporaryPassword,
    });
  })
);

/* ------------------------------------------------------------------ */
/* Claims, appointments, audit log                                     */
/* ------------------------------------------------------------------ */

router.get(
  '/claims',
  asyncRoute(async (req, res) => {
    const paging = {
      page: Math.max(1, Number.parseInt(req.query.page, 10) || 1),
      pageSize: Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 10)),
    };
    const result = await listClaims({
      search: String(req.query.search || '').trim(),
      status: String(req.query.status || '').trim(),
      ...paging,
    });
    return res.json({ ...pagePayload(result, paging), statuses: result.statuses });
  })
);

router.get(
  '/appointments',
  asyncRoute(async (req, res) => {
    const paging = {
      page: Math.max(1, Number.parseInt(req.query.page, 10) || 1),
      pageSize: Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 10)),
    };
    const result = await listAppointments({
      search: String(req.query.search || '').trim(),
      status: String(req.query.status || '').trim(),
      mode: String(req.query.mode || '').trim(),
      ...paging,
    });
    return res.json(pagePayload(result, paging));
  })
);

router.get(
  '/audit-log',
  asyncRoute(async (req, res) => {
    const paging = {
      page: Math.max(1, Number.parseInt(req.query.page, 10) || 1),
      pageSize: Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 10)),
    };
    const result = await listAuditLog({
      search: String(req.query.search || '').trim(),
      action: String(req.query.action || '').trim(),
      ...paging,
    });
    return res.json({ ...pagePayload(result, paging), actions: result.actions });
  })
);

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

router.get(
  '/settings',
  asyncRoute(async (req, res) => {
    return res.json(await getSettings());
  })
);

router.put(
  '/settings',
  asyncRoute(async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const values = {};

    if (typeof body.clinicName === 'string' && body.clinicName.trim()) {
      values.clinicName = body.clinicName.trim().slice(0, 120);
    }
    if (typeof body.supportEmail === 'string' && EMAIL_RE.test(body.supportEmail.trim())) {
      values.supportEmail = body.supportEmail.trim();
    }
    if (typeof body.timezone === 'string' && body.timezone.trim()) {
      values.timezone = body.timezone.trim().slice(0, 64);
    }
    if (Number.isFinite(Number(body.sessionTimeoutMinutes))) {
      values.sessionTimeoutMinutes = Math.min(
        1440,
        Math.max(15, Number(body.sessionTimeoutMinutes))
      );
    }
    for (const key of ['requireMfaForAdmins', 'emailAlerts', 'maintenanceMode']) {
      if (typeof body[key] === 'boolean') values[key] = body[key];
    }
    if (['hourly', 'daily', 'weekly'].includes(body.alertDigest)) {
      values.alertDigest = body.alertDigest;
    }

    if (Object.keys(values).length === 0) {
      return res.status(400).json({ error: 'No valid settings were supplied.' });
    }

    const saved = await saveSettings(values, req.session.sub);

    await recordAudit(req, {
      action: 'admin.settings_update',
      resourceType: 'settings',
      resourceId: 'admin_settings',
      details: { fields: Object.keys(values) },
    });

    return res.json(saved);
  })
);

export default router;
