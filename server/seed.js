/**
 * Nevrossa Health AI — Demo data seed
 *
 * Inserts clearly fake demo accounts and sample clinical data. Passwords are
 * stored as scrypt hashes; no plaintext is persisted.
 *
 * Safe to re-run: rows use fixed UUIDs and are inserted with
 * `ON CONFLICT DO NOTHING`, so existing data is never overwritten.
 *
 * Usage: npm run db:seed
 */

import './env.js';
import { pool, closePool } from './db.js';
import { hashPassword } from './auth.js';
import { INITIAL_CLINICAL_STATE } from './clinicalData.js';

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'nevrossa-demo-2026';
const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'clinician@nevrossa.demo').trim().toLowerCase();
const DEMO_ADMIN_EMAIL = (process.env.DEMO_ADMIN_EMAIL || 'admin@nevrossa.demo')
  .trim()
  .toLowerCase();

// Fixed IDs keep the seed idempotent.
const ID = {
  adminUser: '00000000-0000-4000-8000-000000000000',
  doctorUser: '11111111-1111-4111-8111-111111111111',
  billingUser: '22222222-2222-4222-8222-222222222222',
  patientUser: '33333333-3333-4333-8333-333333333333',
  alex: '44444444-4444-4444-8444-444444444444',
  jordan: '55555555-5555-4555-8555-555555555555',
  encounter: (n) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`,
  claim: (n) => `bbbbbbbb-bbbb-4bbb-8bbb-00000000000${n}`,
  deniedClaim: (n) => `bbbbbbbb-bbbb-4bbb-8bbb-10000000000${n}`,
  lab: (n) => `cccccccc-cccc-4ccc-8ccc-00000000000${n}`,
  vital: (n) => `dddddddd-dddd-4ddd-8ddd-00000000000${n}`,
  appointment: (n) => `eeeeeeee-eeee-4eee-8eee-00000000000${n}`,
  priorAuth: (n) => `ffffffff-ffff-4fff-8fff-00000000000${n}`,
  chat: (n) => `1a1a1a1a-1a1a-4a1a-8a1a-00000000000${n}`,
  meal: (n) => `2b2b2b2b-2b2b-4b2b-8b2b-00000000000${n}`,
};

/**
 * Parse a display date like "Oct 15, 2026" into YYYY-MM-DD, falling back to today.
 * Uses local calendar parts: converting through toISOString() would shift the
 * day for timezones ahead of UTC.
 */
function toIsoDate(displayDate) {
  const parsed = new Date(displayDate);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${parsed.getFullYear()}-${month}-${day}`;
}

/** Parse a display time like "07:00 AM" into a timestamp on today's date. */
function toTodayTimestamp(displayTime) {
  const parsed = new Date(`${new Date().toISOString().slice(0, 10)} ${displayTime}`);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function daysFromNow(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

async function seed() {
  const client = await pool.connect();
  const passwordHash = hashPassword(DEMO_PASSWORD);
  const { patient, encounters, claims, labs, meals } = INITIAL_CLINICAL_STATE;

  try {
    await client.query('BEGIN');

    // --- Demo accounts -----------------------------------------------------
    const users = [
      [ID.doctorUser, DEMO_EMAIL, 'Dr. Trial Clinician', 'Doctor', 'Trial account', 'DC'],
      [
        ID.billingUser,
        'billing@nevrossa.demo',
        'Riley Trial Biller',
        'Billing Staff',
        'RCM Admin',
        'RB',
      ],
      [
        ID.patientUser,
        'alex.morgan@healthai.test',
        'Alex Morgan',
        'Patient',
        'Insured Member',
        'AM',
      ],
      [ID.adminUser, DEMO_ADMIN_EMAIL, 'Avery Trial Admin', 'Admin', 'Platform Admin', 'AA'],
    ];

    for (const [id, email, name, role, roleBadge, initials] of users) {
      await client.query(
        `INSERT INTO users (id, email, password_hash, name, role, role_badge, avatar_initials)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT DO NOTHING`,
        [id, email, passwordHash, name, role, roleBadge, initials]
      );
    }

    // --- Patients ---------------------------------------------------------
    await client.query(
      `INSERT INTO patients (
         id, user_id, full_name, email, mrn, plan,
         deductible_met, deductible_max, oop_met, oop_max,
         rhr, hrv, readiness, dob, sex
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT DO NOTHING`,
      [
        ID.alex,
        ID.patientUser,
        patient.name,
        patient.email,
        patient.id,
        patient.plan,
        patient.deductibleMet,
        patient.deductibleMax,
        patient.oopMet,
        patient.oopMax,
        patient.rhr,
        patient.hrv,
        patient.readiness,
        patient.dob,
        patient.sex,
      ]
    );

    await client.query(
      `INSERT INTO patients (id, full_name, email, mrn, plan, dob, sex)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      [
        ID.jordan,
        'Jordan Rivera',
        'jordan.rivera@healthai.test',
        '#NV-5518204',
        'Aetna Choice POS II',
        '1987-02-03',
        'Male',
      ]
    );

    // --- Encounters -------------------------------------------------------
    for (const [index, encounter] of encounters.entries()) {
      const soap = encounter.soap || {};
      await client.query(
        `INSERT INTO encounters (
           id, patient_id, title, provider, encounter_date, cpt, icd,
           billed, insurance, patient_pay, status,
           soap_subjective, soap_objective, soap_assessment, soap_plan
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT DO NOTHING`,
        [
          ID.encounter(index + 1),
          ID.alex,
          encounter.title,
          encounter.provider,
          toIsoDate(encounter.date),
          encounter.cpt,
          encounter.icd,
          encounter.billed,
          encounter.insurance,
          encounter.patientPay,
          encounter.status,
          soap.subjective || null,
          soap.objective || null,
          soap.assessment || null,
          soap.plan || null,
        ]
      );
    }

    await client.query(
      `INSERT INTO encounters (
         id, patient_id, title, provider, encounter_date, cpt, icd,
         billed, insurance, patient_pay, status, soap_assessment
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT DO NOTHING`,
      [
        ID.encounter(3),
        ID.jordan,
        'Annual Physical · Primary Care',
        'Dr. Priya Raman, MD',
        '2026-09-04',
        '99396',
        'Z00.00 (General adult medical exam)',
        210,
        168,
        42,
        'Signed & Completed',
        'Routine preventive visit. No acute findings.',
      ]
    );

    // --- Claims -----------------------------------------------------------
    for (const [index, claim] of claims.entries()) {
      await client.query(
        `INSERT INTO claims (
           id, patient_id, encounter_id, claim_number, title, service_date,
           billed, insurance_paid, copay, status, icd, cpt, insurer, denial_reason
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT DO NOTHING`,
        [
          // Denied demo claims use their own IDs so they never collide with the
          // Jordan claim seeded below with ID.claim(4).
          claim.status === 'Denied' ? ID.deniedClaim(index) : ID.claim(index + 1),
          ID.alex,
          encounters[index] ? ID.encounter(index + 1) : null,
          claim.id,
          claim.title,
          toIsoDate(claim.date),
          claim.billed,
          claim.insurancePaid,
          claim.copay,
          claim.status,
          claim.icd || null,
          claim.cpt || null,
          claim.insurer || null,
          claim.denialReason || null,
        ]
      );
    }

    await client.query(
      `INSERT INTO claims (
         id, patient_id, claim_number, title, service_date,
         billed, insurance_paid, copay, status, icd
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT DO NOTHING`,
      [
        ID.claim(4),
        ID.jordan,
        'CLM-284701',
        'Annual Physical · CPT 99396',
        '2026-09-04',
        210,
        168,
        42,
        'Approved',
        'Z00.00',
      ]
    );

    // --- Lab results ------------------------------------------------------
    for (const [index, lab] of labs.entries()) {
      await client.query(
        `INSERT INTO lab_results (
           id, patient_id, encounter_id, analyte, value, unit,
           reference_range, status, badge, action, collected_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT DO NOTHING`,
        [
          ID.lab(index + 1),
          ID.alex,
          ID.encounter(1),
          lab.analyte,
          lab.val,
          lab.unit,
          lab.range,
          lab.status,
          lab.badge,
          lab.action,
          '2026-10-15',
        ]
      );
    }

    // --- Vitals -----------------------------------------------------------
    for (let day = 1; day <= 7; day += 1) {
      await client.query(
        `INSERT INTO vitals (id, patient_id, recorded_at, resting_hr, hrv_ms, readiness_score, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT DO NOTHING`,
        [
          ID.vital(day),
          ID.alex,
          daysFromNow(day - 7),
          52 + (day % 3),
          44 + day,
          80 + day,
          'Demo wearable sync.',
        ]
      );
    }

    // --- Appointments -----------------------------------------------------
    const appointments = [
      ['Dr. Sarah Chen, MD', 3, 'telehealth', 'Scheduled', 'HRV follow-up'],
      ['Dr. Priya Raman, MD', 12, 'in-person', 'Scheduled', 'Annual physical'],
      ['Dr. Sarah Chen, MD', -18, 'in-person', 'Completed', 'Knee pain evaluation'],
    ];
    for (const [index, [provider, offset, mode, status, reason]] of appointments.entries()) {
      await client.query(
        `INSERT INTO appointments (id, patient_id, provider, starts_at, mode, status, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT DO NOTHING`,
        [ID.appointment(index + 1), ID.alex, provider, daysFromNow(offset), mode, status, reason]
      );
    }

    // --- Prior authorizations --------------------------------------------
    const priorAuths = [
      [
        'PA-2026-004821',
        'MRI right knee without contrast',
        '73721',
        'BlueCross BlueShield PPO',
        'Approved',
        -21,
        -14,
      ],
      [
        'PA-2026-005133',
        'Physical therapy, 12 visits',
        '97110',
        'BlueCross BlueShield PPO',
        'Submitted',
        -3,
        null,
      ],
    ];
    for (const [index, [authNumber, service, cpt, payer, status, submitted, decided]] of priorAuths.entries()) {
      await client.query(
        `INSERT INTO prior_authorizations (
           id, patient_id, auth_number, service, cpt, payer, status, submitted_at, decided_at, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT DO NOTHING`,
        [
          ID.priorAuth(index + 1),
          ID.alex,
          authNumber,
          service,
          cpt,
          payer,
          status,
          daysFromNow(submitted),
          decided === null ? null : daysFromNow(decided),
          'Sample prior authorization (demo data only).',
        ]
      );
    }

    // --- Chat messages ----------------------------------------------------
    const chatMessages = [
      ['user', 'What does a resting HR of 54 bpm mean for my training?'],
      [
        'assistant',
        'A resting heart rate of 54 bpm is common in endurance-trained adults. This is demo content, not medical advice.',
      ],
    ];
    for (const [index, [role, content]] of chatMessages.entries()) {
      await client.query(
        `INSERT INTO chat_messages (id, patient_id, user_id, role, content, created_at)
         VALUES ($1, $2, $3, $4, $5, now() - ($6 || ' minutes')::interval)
         ON CONFLICT DO NOTHING`,
        [ID.chat(index + 1), ID.alex, ID.patientUser, role, content, (index + 1) * 5]
      );
    }

    // --- Meals ------------------------------------------------------------
    for (const [index, meal] of meals.entries()) {
      await client.query(
        `INSERT INTO meals (id, patient_id, description, eaten_at, calories, protein_g, carbs_g, tag)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT DO NOTHING`,
        [
          ID.meal(index + 1),
          ID.alex,
          meal.desc,
          toTodayTimestamp(meal.time),
          meal.cal,
          meal.prot,
          meal.carb,
          meal.tag,
        ]
      );
    }

    await client.query('COMMIT');

    const counts = await client.query(
      `SELECT 'users' AS table_name, count(*) FROM users
       UNION ALL SELECT 'patients', count(*) FROM patients
       UNION ALL SELECT 'encounters', count(*) FROM encounters
       UNION ALL SELECT 'vitals', count(*) FROM vitals
       UNION ALL SELECT 'lab_results', count(*) FROM lab_results
       UNION ALL SELECT 'claims', count(*) FROM claims
       UNION ALL SELECT 'prior_authorizations', count(*) FROM prior_authorizations
       UNION ALL SELECT 'appointments', count(*) FROM appointments
       UNION ALL SELECT 'chat_messages', count(*) FROM chat_messages
       UNION ALL SELECT 'meals', count(*) FROM meals
       UNION ALL SELECT 'audit_log', count(*) FROM audit_log`
    );

    console.log('Seed complete (demo data only). Row counts:');
    for (const row of counts.rows) {
      console.log(`  ${row.table_name.padEnd(20)} ${row.count}`);
    }
    console.log(
      `Demo accounts use the password from DEMO_PASSWORD ` +
        `(${DEMO_EMAIL} is the doctor, ${DEMO_ADMIN_EMAIL} is the admin).`
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    await closePool();
  }
}

seed().catch((err) => {
  console.error(`Seed failed: ${err.message}`);
  process.exitCode = 1;
});
