-- 004_signup_fields.sql — practice-admin signup and practice metadata
-- Safe to re-run: every statement is idempotent.

-- Self-service sign-up offers Doctor, Billing Staff and Practice Admin. The
-- platform-level Admin role is created by an administrator only.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('Doctor', 'Billing Staff', 'Practice Admin', 'Patient', 'Admin'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS practice_name TEXT;

-- The seeded workspace is a trial, not a "demo". Normalise the display labels.
UPDATE users SET role_badge = 'Trial account' WHERE role_badge = 'Demo Account';
UPDATE users SET name = 'Dr. Trial Clinician' WHERE name = 'Dr. Demo Clinician';
UPDATE users SET name = 'Riley Trial Biller' WHERE name = 'Riley Demo Biller';
UPDATE users SET name = 'Avery Trial Admin' WHERE name = 'Avery Demo Admin';
