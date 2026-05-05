CREATE TABLE business_token (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id  UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    access_token TEXT NOT NULL,  -- AES-256-GCM encrypted at application layer
    token_type   VARCHAR(50) NOT NULL DEFAULT 'Bearer',
    expires_at   TIMESTAMP,
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_business_token_customer ON business_token(customer_id);
