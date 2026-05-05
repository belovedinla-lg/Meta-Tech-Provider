CREATE TABLE onboarding_event_log (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    waba_id      VARCHAR(100) NOT NULL,
    event_type   VARCHAR(100) NOT NULL,
    outcome      VARCHAR(20) NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE')),
    error_detail TEXT,
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_onboarding_log_waba ON onboarding_event_log(waba_id, created_at);

CREATE TABLE idempotency_record (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key  VARCHAR(255) UNIQUE NOT NULL,
    response_body    TEXT NOT NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    expires_at       TIMESTAMP NOT NULL
);

CREATE INDEX idx_idempotency_key ON idempotency_record(idempotency_key);
CREATE INDEX idx_idempotency_expires ON idempotency_record(expires_at);
