/**
 * Nevrossa Health AI — Audit log writer
 *
 * Append-only record of every read or write of patient data. Never include
 * PHI in `details`; record identifiers and actions only.
 */

import { query } from './db.js';

/** Resolve the caller's IP without trusting a full spoofable header chain. */
function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

/**
 * Write one audit_log row. Callers await this so a failed audit write surfaces
 * as a failed request rather than silently losing the record.
 */
export async function recordAudit(req, { action, resourceType, resourceId = null, patientId = null, details = null }) {
  const session = req.session || {};

  await query(
    `INSERT INTO audit_log (
       user_id, user_role, action, resource_type, resource_id, patient_id, ip_address, details
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      session.sub || null,
      session.role || null,
      action,
      resourceType,
      resourceId === null ? null : String(resourceId),
      patientId,
      clientIp(req),
      details === null ? null : JSON.stringify(details),
    ]
  );
}
