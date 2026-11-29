-- 002_admin_panel.sql — admin role, account status and admin settings
-- Safe to re-run: every statement is idempotent.

-- The original CHECK only allowed the three clinical roles. Recreate it with Admin.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('Doctor', 'Billing Staff', 'Patient', 'Admin'));

-- Suspending an account is a status change, never a delete (audit history stays intact).
ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users
  ADD CONSTRAINT users_status_check
  CHECK (status IN ('Active', 'Suspended'));

CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS claims_status_idx ON claims (status);

-- Single-row store for the admin Settings page.
CREATE TABLE IF NOT EXISTS admin_settings (
  id         INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  values     JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES users (id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
