-- Long-lived API keys for external systems (PrismOS, finance, etc.) to send
-- messages on behalf of a WABA. Keys are SHA-256 hashed at rest; we only ever
-- show the full token once at creation time. The prefix is stored in clear
-- so the management UI can identify keys without knowing the secret.
CREATE TABLE api_key (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id         UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id             VARCHAR(100) NOT NULL,
    name                VARCHAR(120) NOT NULL,
    key_prefix          VARCHAR(32) NOT NULL UNIQUE,
    key_hash            VARCHAR(128) NOT NULL,
    last_used_at        TIMESTAMP,
    created_at          TIMESTAMP NOT NULL DEFAULT now(),
    created_by_user_id  UUID REFERENCES app_user(id) ON DELETE SET NULL,
    revoked_at          TIMESTAMP
);

CREATE INDEX idx_api_key_active_prefix ON api_key(key_prefix) WHERE revoked_at IS NULL;
CREATE INDEX idx_api_key_waba ON api_key(waba_id);
