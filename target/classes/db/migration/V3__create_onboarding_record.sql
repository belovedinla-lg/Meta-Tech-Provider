CREATE TABLE onboarding_record (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id      UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id          VARCHAR(100) NOT NULL,
    status           VARCHAR(50) NOT NULL DEFAULT 'INITIATED',
    error_detail     TEXT,
    retry_count      INT NOT NULL DEFAULT 0,
    idempotency_key  VARCHAR(255),
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    updated_at       TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_onboarding_waba ON onboarding_record(waba_id);
CREATE INDEX idx_onboarding_idempotency ON onboarding_record(idempotency_key);
