-- 003_soap_status.sql — AI SOAP note draft/reviewed status
-- Safe to re-run: applied files are tracked in schema_migrations.

ALTER TABLE encounters ADD COLUMN IF NOT EXISTS soap_status TEXT NOT NULL DEFAULT 'draft';
CREATE INDEX IF NOT EXISTS encounters_soap_status_idx ON encounters (soap_status);
