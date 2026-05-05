-- WhatsApp message templates managed by the customer through our UI and synced
-- with Meta's /message_templates endpoint. v1: BODY component only — headers,
-- footers, and buttons come later. Approval status is async; we poll Meta or
-- read the status webhook to keep meta_status fresh.
CREATE TABLE template (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id           UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id               VARCHAR(100) NOT NULL,
    name                  VARCHAR(512) NOT NULL,
    language_code         VARCHAR(20)  NOT NULL,
    category              VARCHAR(50)  NOT NULL,
    body_text             TEXT         NOT NULL,
    meta_template_id      VARCHAR(100),
    meta_status           VARCHAR(50),
    meta_rejection_reason TEXT,
    created_at            TIMESTAMP    NOT NULL DEFAULT now(),
    updated_at            TIMESTAMP    NOT NULL DEFAULT now(),
    UNIQUE (waba_id, name, language_code)
);

CREATE INDEX idx_template_waba_status ON template(waba_id, meta_status);
