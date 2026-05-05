-- Audit ledger for admin impersonations. One row per session.
-- end_reason: STOPPED (admin clicked Stop), EXPIRED (JWT timed out), null (still active).
CREATE TABLE impersonation_event (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_email           VARCHAR(255) NOT NULL,
    target_waba_id        VARCHAR(100) NOT NULL,
    target_business_name  VARCHAR(255),
    started_at            TIMESTAMP NOT NULL DEFAULT now(),
    ended_at              TIMESTAMP,
    end_reason            VARCHAR(20),
    ip_address            VARCHAR(64),
    user_agent            TEXT
);

CREATE INDEX idx_impersonation_event_admin_started ON impersonation_event(admin_email, started_at DESC);
CREATE INDEX idx_impersonation_event_waba_started  ON impersonation_event(target_waba_id, started_at DESC);

-- Hard immutability: rows can be inserted and updated (to set ended_at), but never deleted.
-- Even a direct SQL DELETE will be rejected. No application-level escape hatch.
CREATE OR REPLACE FUNCTION prevent_impersonation_event_delete()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'impersonation_event rows are immutable (audit log)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER impersonation_event_no_delete
BEFORE DELETE ON impersonation_event
FOR EACH ROW EXECUTE FUNCTION prevent_impersonation_event_delete();
