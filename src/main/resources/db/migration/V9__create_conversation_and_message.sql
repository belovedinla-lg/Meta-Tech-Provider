CREATE TABLE conversation (
    id                  UUID PRIMARY KEY,
    customer_id         UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id             VARCHAR(255) NOT NULL,
    contact_phone       VARCHAR(32) NOT NULL,
    contact_name        VARCHAR(255),
    assigned_agent_id   UUID REFERENCES app_user(id) ON DELETE SET NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    bot_handling        BOOLEAN NOT NULL DEFAULT TRUE,
    last_message_at     TIMESTAMP NOT NULL,
    last_inbound_at     TIMESTAMP,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (waba_id, contact_phone)
);

CREATE INDEX idx_conversation_waba_id_last_message ON conversation(waba_id, last_message_at DESC);
CREATE INDEX idx_conversation_assigned_agent ON conversation(assigned_agent_id);

CREATE TABLE message (
    id                  UUID PRIMARY KEY,
    conversation_id     UUID NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    direction           VARCHAR(20) NOT NULL,
    type                VARCHAR(20) NOT NULL,
    content             JSONB NOT NULL,
    text_body           TEXT,
    wa_message_id       VARCHAR(255) UNIQUE,
    status              VARCHAR(20),
    sender_user_id      UUID REFERENCES app_user(id) ON DELETE SET NULL,
    error_detail        TEXT,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    search_vector       TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', COALESCE(text_body, ''))) STORED
);

CREATE INDEX idx_message_conversation_created ON message(conversation_id, created_at DESC);
CREATE INDEX idx_message_search ON message USING GIN (search_vector);
