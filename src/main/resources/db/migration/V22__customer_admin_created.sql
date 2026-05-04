-- Admin-led onboarding: create a customer record before the WABA is connected.
-- The owner is invited, accepts the invitation, then runs embedded signup which
-- attaches a WABA to their pre-existing customer row.

-- Allow customer rows to live without a WABA (CREATED state).
ALTER TABLE customer ALTER COLUMN waba_id DROP NOT NULL;

-- The plain UNIQUE constraint can't coexist with multiple null waba_ids; replace
-- with a partial unique index that skips nulls but enforces uniqueness for set values.
ALTER TABLE customer DROP CONSTRAINT customer_waba_id_key;
CREATE UNIQUE INDEX uniq_customer_waba_id ON customer(waba_id) WHERE waba_id IS NOT NULL;

-- Add CREATED to the allowed status values.
ALTER TABLE customer DROP CONSTRAINT customer_status_check;
ALTER TABLE customer ADD CONSTRAINT customer_status_check
    CHECK (status::text = ANY (ARRAY['CREATED', 'PENDING', 'ACTIVE', 'FAILED']::text[]));
