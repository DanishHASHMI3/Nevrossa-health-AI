-- 002_claim_appeal_fields.sql — denial details for claim appeals

ALTER TABLE claims ADD COLUMN IF NOT EXISTS cpt TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS insurer TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS denial_reason TEXT;
