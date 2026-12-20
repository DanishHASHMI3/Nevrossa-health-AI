/**
 * Nevrossa Health AI — Patient data access layer (Postgres)
 *
 * Every function receives the caller's session so role-based scoping happens in
 * SQL. All values are passed as query parameters; table and column names are
 * internal constants, never client input.
 *
 * Rows are mapped to the camelCase shapes the frontend already consumes.
 */

import { query, queryOne } from './db.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

const toNumber = (value) => (value === null || value === undefined ? 0 : Number(value));

function toIsoDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/** "Oct 15, 2026" — the format the UI renders. Accepts a Date or a date string. */
function displayDate(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(`${toIsoDate(value)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function displayTime(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Normalize a date the client sent (display string or ISO) to YYYY-MM-DD. */
function normalizeDate(value) {
  if (!value) return null;
  // Already a calendar date: keep it verbatim so it cannot shift across timezones.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${parsed.getFullYear()}-${month}-${day}`;
}

export function mapPatient(row) {
  if (!row) return null;
  return {
    id: row.mrn,
    name: row.full_name,
    email: row.email,
    plan: row.plan,
    deductibleMet: toNumber(row.deductible_met),
    deductibleMax: toNumber(row.deductible_max),
    oopMet: toNumber(row.oop_met),
    oopMax: toNumber(row.oop_max),
    rhr: row.rhr,
    hrv: row.hrv,
    readiness: row.readiness,
    dob: toIsoDate(row.dob),
    sex: row.sex,
  };
}

export function mapEncounter(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    provider: row.provider,
    date: displayDate(row.encounter_date),
    cpt: row.cpt,
    icd: row.icd,
    billed: toNumber(row.billed),
    insurance: toNumber(row.insurance),
    patientPay: toNumber(row.patient_pay),
    status: row.status,
    soapStatus: row.soap_status || 'draft',
    soap: {
      subjective: row.soap_subjective,
      objective: row.soap_objective,
      assessment: row.soap_assessment,
      plan: row.soap_plan,
    },
  };
}

export function mapClaim(row) {
  if (!row) return null;
  return {
    id: row.claim_number,
    title: row.title,
    date: displayDate(row.service_date),
    billed: toNumber(row.billed),
    insurancePaid: toNumber(row.insurance_paid),
    copay: toNumber(row.copay),
    status: row.status,
    icd: row.icd,
    cpt: row.cpt || null,
    insurer: row.insurer || null,
    denialReason: row.denial_reason || null,
  };
}

export function mapLab(row) {
  if (!row) return null;
  return {
    id: row.id,
    analyte: row.analyte,
    val: row.value,
    unit: row.unit,
    range: row.reference_range,
    status: row.status,
    badge: row.badge,
    action: row.action,
    collectedAt: toIsoDate(row.collected_at),
  };
}

export function mapMeal(row) {
  if (!row) return null;
  return {
    id: row.id,
    desc: row.description,
    time: displayTime(row.eaten_at),
    cal: row.calories,
    prot: row.protein_g,
    carb: row.carbs_g,
    tag: row.tag,
    eatenAt: row.eaten_at,
  };
}

export function mapPriorAuth(row) {
  if (!row) return null;
  return {
    id: row.id,
    authNumber: row.auth_number,
    service: row.service,
    cpt: row.cpt,
    payer: row.payer,
    status: row.status,
    submittedAt: row.submitted_at,
    decidedAt: row.decided_at,
    notes: row.notes,
  };
}

/**
 * Patient ids the caller may access.
 *  - Doctor / Billing Staff: null means "no filter" (all patients).
 *  - Patient: only the patient row linked to their account.
 */
export async function patientScope(session) {
  if (!session) return [];
  if (session.role === 'Patient') {
    const row = await queryOne('SELECT id FROM patients WHERE user_id = $1', [session.sub]);
    return row ? [row.id] : [];
  }
  return null;
}

/** Build a safe WHERE fragment for a scope. `column` is an internal constant. */
function scopeClause(scope, column = 'patient_id') {
  if (scope === null) return { sql: '', params: [] };
  if (scope.length === 0) return { sql: ' WHERE FALSE', params: [] };
  return { sql: ` WHERE ${column} = ANY($1::uuid[])`, params: [scope] };
}

/**
 * The patient row shown in the dashboard: the caller's own, or the first
 * patient. The id tie-break matters because the seeded patients share a
 * creation timestamp, and the demo patient is seeded first.
 */
export async function getPrimaryPatient(session) {
  const scope = await patientScope(session);
  if (scope !== null) {
    if (scope.length === 0) return null;
    return queryOne('SELECT * FROM patients WHERE id = $1', [scope[0]]);
  }
  return queryOne('SELECT * FROM patients ORDER BY created_at ASC, id ASC LIMIT 1');
}

/** Resolve a patient id the caller is allowed to write to. */
export async function resolveWritablePatientId(session, requestedId) {
  const scope = await patientScope(session);

  if (scope !== null) {
    if (scope.length === 0) return null;
    if (requestedId && !scope.includes(requestedId)) return null;
    return scope[0];
  }

  if (isUuid(requestedId)) {
    const row = await queryOne('SELECT id FROM patients WHERE id = $1', [requestedId]);
    return row ? row.id : null;
  }

  const primary = await getPrimaryPatient(session);
  return primary ? primary.id : null;
}

const PATIENT_UPDATABLE = {
  name: 'full_name',
  email: 'email',
  plan: 'plan',
  deductibleMet: 'deductible_met',
  deductibleMax: 'deductible_max',
  oopMet: 'oop_met',
  oopMax: 'oop_max',
  rhr: 'rhr',
  hrv: 'hrv',
  readiness: 'readiness',
  dob: 'dob',
  sex: 'sex',
};

/** Update allow-listed patient fields. Returns the updated row or null. */
export async function updatePatient(session, patientId, updates) {
  const sets = [];
  const params = [];

  for (const [key, column] of Object.entries(PATIENT_UPDATABLE)) {
    if (!Object.prototype.hasOwnProperty.call(updates || {}, key)) continue;
    const value = updates[key];
    params.push(value === '' ? null : value);
    sets.push(`${column} = $${params.length}`);
  }

  if (sets.length === 0) return queryOne('SELECT * FROM patients WHERE id = $1', [patientId]);

  sets.push('updated_at = now()');
  params.push(patientId);

  return queryOne(
    `UPDATE patients SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
}

export async function listEncounters(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM encounters${clause.sql} ORDER BY encounter_date DESC, created_at DESC`,
    clause.params
  );
  return rows;
}

export async function createEncounter(session, payload, patientId) {
  const soap = payload?.soap && typeof payload.soap === 'object' ? payload.soap : {};
  const soapStatus = typeof payload?.soapStatus === 'string' ? payload.soapStatus : 'draft';

  return queryOne(
    `INSERT INTO encounters (
       patient_id, title, provider, encounter_date, cpt, icd,
       billed, insurance, patient_pay, status, soap_status,
       soap_subjective, soap_objective, soap_assessment, soap_plan
     ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING *`,
    [
      patientId,
      payload.title,
      payload.provider || null,
      normalizeDate(payload.date),
      payload.cpt || null,
      payload.icd || null,
      toNumber(payload.billed),
      toNumber(payload.insurance),
      toNumber(payload.patientPay),
      payload.status || 'Signed & Completed',
      soapStatus,
      soap.subjective || null,
      soap.objective || null,
      soap.assessment || null,
      soap.plan || null,
    ]
  );
}

export async function listClaims(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM claims${clause.sql} ORDER BY service_date DESC, created_at DESC`,
    clause.params
  );
  return rows;
}

export async function createClaim(session, payload, patientId) {
  const billed = toNumber(payload.billed);
  const claimNumber = `CLM-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 100)
    .toString()
    .padStart(2, '0')}`;

  return queryOne(
    `INSERT INTO claims (
       patient_id, claim_number, title, service_date, billed, insurance_paid, copay, status, icd
     ) VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      patientId,
      claimNumber,
      payload.title || `Claim · CPT ${payload.cpt || '99214'}`,
      normalizeDate(payload.date),
      billed,
      Math.round(billed * 0.8),
      Math.round(billed * 0.2),
      payload.status || 'Processing',
      payload.icd || null,
    ]
  );
}

export async function listLabs(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM lab_results${clause.sql} ORDER BY collected_at DESC, created_at DESC`,
    clause.params
  );
  return rows;
}

export async function listVitals(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM vitals${clause.sql} ORDER BY recorded_at DESC`,
    clause.params
  );
  return rows;
}

export async function listPatientAppointments(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM appointments${clause.sql} ORDER BY starts_at DESC`,
    clause.params
  );
  return rows;
}

/** Minimal patient directory for the staff patient picker. */
// Same order as getPrimaryPatient, so a picker that defaults to the first entry
// queries the same patient the dashboard shows.
export async function listPatientDirectory() {
  const { rows } = await query(
    'SELECT id, mrn, full_name FROM patients ORDER BY created_at ASC, id ASC'
  );
  return rows;
}

export async function listMeals(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM meals${clause.sql} ORDER BY eaten_at DESC`,
    clause.params
  );
  return rows;
}

export async function createMeal(session, payload, patientId) {
  return queryOne(
    `INSERT INTO meals (patient_id, description, calories, protein_g, carbs_g, tag)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      patientId,
      payload.desc || payload.description || 'Logged meal',
      toNumber(payload.cal ?? payload.calories),
      toNumber(payload.prot ?? payload.protein_g),
      toNumber(payload.carb ?? payload.carbs_g),
      payload.tag || 'Logged Meal',
    ]
  );
}

export async function listPriorAuthorizations(session, scope) {
  const activeScope = scope === undefined ? await patientScope(session) : scope;
  const clause = scopeClause(activeScope);
  const { rows } = await query(
    `SELECT * FROM prior_authorizations${clause.sql} ORDER BY created_at DESC`,
    clause.params
  );
  return rows;
}

export async function createPriorAuthorization(session, payload, patientId) {
  const authNumber =
    payload.authNumber ||
    `PA-${new Date().getUTCFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

  return queryOne(
    `INSERT INTO prior_authorizations (
       patient_id, auth_number, service, cpt, payer, status, submitted_at, notes
     ) VALUES ($1, $2, $3, $4, $5, $6, now(), $7)
     RETURNING *`,
    [
      patientId,
      authNumber,
      payload.service || 'Prior authorization request',
      payload.cpt || null,
      payload.payer || null,
      payload.status || 'Submitted',
      payload.notes || null,
    ]
  );
}
