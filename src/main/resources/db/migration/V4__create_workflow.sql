CREATE TABLE workflow (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id    UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id        VARCHAR(100) NOT NULL,
    name           VARCHAR(255) NOT NULL,
    trigger_type   VARCHAR(50) NOT NULL
                       CHECK (trigger_type IN ('KEYWORD_MATCH', 'MESSAGE_RECEIVED', 'ACCOUNT_STATUS_CHANGE')),
    trigger_config JSONB NOT NULL DEFAULT '{}',
    actions        JSONB NOT NULL DEFAULT '[]',
    is_active      BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMP NOT NULL DEFAULT now(),
    updated_at     TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_workflow_waba_active ON workflow(waba_id, is_active);
CREATE INDEX idx_workflow_customer ON workflow(customer_id);
