-- 001_init.sql — Nevrossa Health AI baseline schema
-- Every table uses a UUID primary key, foreign keys, indexes and timestamps.

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('Doctor', 'Billing Staff', 'Patient')),
  role_badge      TEXT,
  avatar_initials TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Case-insensitive uniqueness: one account per email address.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));

CREATE TABLE IF NOT EXISTS patients (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID UNIQUE REFERENCES users (id) ON DELETE SET NULL,
  full_name      TEXT NOT NULL,
  email          TEXT,
  mrn            TEXT NOT NULL UNIQUE,
  plan           TEXT,
  deductible_met NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deductible_max NUMERIC(10, 2) NOT NULL DEFAULT 0,
  oop_met        NUMERIC(10, 2) NOT NULL DEFAULT 0,
  oop_max        NUMERIC(10, 2) NOT NULL DEFAULT 0,
  rhr            INTEGER,
  hrv            INTEGER,
  readiness      INTEGER,
  dob            DATE,
  sex            TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patients_user_id_idx ON patients (user_id);

CREATE TABLE IF NOT EXISTS encounters (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id        UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  title             TEXT NOT NULL,
  provider          TEXT,
  encounter_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  cpt               TEXT,
  icd               TEXT,
  billed            NUMERIC(10, 2) NOT NULL DEFAULT 0,
  insurance         NUMERIC(10, 2) NOT NULL DEFAULT 0,
  patient_pay       NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'Signed & Completed',
  soap_subjective   TEXT,
  soap_objective    TEXT,
  soap_assessment   TEXT,
  soap_plan         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS encounters_patient_date_idx
  ON encounters (patient_id, encounter_date DESC);

CREATE TABLE IF NOT EXISTS vitals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id      UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  resting_hr      INTEGER,
  hrv_ms          INTEGER,
  readiness_score INTEGER,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vitals_patient_recorded_idx
  ON vitals (patient_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS lab_results (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id      UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  encounter_id    UUID REFERENCES encounters (id) ON DELETE SET NULL,
  analyte         TEXT NOT NULL,
  value           TEXT NOT NULL,
  unit            TEXT,
  reference_range TEXT,
  status          TEXT,
  badge           TEXT,
  action          TEXT,
  collected_at    DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lab_results_patient_collected_idx
  ON lab_results (patient_id, collected_at DESC);

CREATE TABLE IF NOT EXISTS claims (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  encounter_id   UUID REFERENCES encounters (id) ON DELETE SET NULL,
  claim_number   TEXT NOT NULL UNIQUE,
  title          TEXT NOT NULL,
  service_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  billed         NUMERIC(10, 2) NOT NULL DEFAULT 0,
  insurance_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  copay          NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'Processing',
  icd            TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS claims_patient_service_date_idx
  ON claims (patient_id, service_date DESC);

CREATE TABLE IF NOT EXISTS prior_authorizations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id   UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  claim_id     UUID REFERENCES claims (id) ON DELETE SET NULL,
  auth_number  TEXT NOT NULL UNIQUE,
  service      TEXT NOT NULL,
  cpt          TEXT,
  payer        TEXT,
  status       TEXT NOT NULL DEFAULT 'Submitted',
  submitted_at TIMESTAMPTZ,
  decided_at   TIMESTAMPTZ,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prior_authorizations_patient_idx
  ON prior_authorizations (patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS appointments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  provider   TEXT NOT NULL,
  starts_at  TIMESTAMPTZ NOT NULL,
  mode       TEXT NOT NULL DEFAULT 'in-person',
  status     TEXT NOT NULL DEFAULT 'Scheduled',
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS appointments_patient_starts_idx
  ON appointments (patient_id, starts_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  user_id    UUID REFERENCES users (id) ON DELETE SET NULL,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_patient_created_idx
  ON chat_messages (patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS meals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id  UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  eaten_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  calories    INTEGER,
  protein_g   INTEGER,
  carbs_g     INTEGER,
  tag         TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meals_patient_eaten_idx
  ON meals (patient_id, eaten_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES users (id) ON DELETE SET NULL,
  user_role     TEXT,
  action        TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id   TEXT,
  patient_id    UUID REFERENCES patients (id) ON DELETE SET NULL,
  ip_address    TEXT,
  details       JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_patient_created_idx
  ON audit_log (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_user_created_idx
  ON audit_log (user_id, created_at DESC);
