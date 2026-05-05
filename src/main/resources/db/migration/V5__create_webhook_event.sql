CREATE TABLE webhook_event (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id         UUID REFERENCES customer(id) ON DELETE SET NULL,
    event_type          VARCHAR(100),
    waba_id             VARCHAR(100) NOT NULL,
    phone_number_id     VARCHAR(100),
    payload             JSONB NOT NULL,
    processing_status   VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
                            CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'FAILED', 'PARSE_FAILED')),
    routing_destination VARCHAR(100),
    processed_at        TIMESTAMP,
    created_at          TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_webhook_event_waba ON webhook_event(waba_id, created_at);
CREATE INDEX idx_webhook_event_status ON webhook_event(processing_status);
