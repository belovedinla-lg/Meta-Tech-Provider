CREATE TABLE flow_run (
    id                  UUID PRIMARY KEY,
    conversation_id     UUID NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    workflow_id         UUID NOT NULL REFERENCES workflow(id) ON DELETE CASCADE,
    current_step_index  INT NOT NULL DEFAULT 0,
    captured_vars       JSONB NOT NULL DEFAULT '{}'::jsonb,
    status              VARCHAR(32) NOT NULL,
    awaiting_var_name   VARCHAR(255),
    last_step_at        TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMP NOT NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Only one active run per conversation at a time.
CREATE UNIQUE INDEX idx_flow_run_active_per_conversation
    ON flow_run(conversation_id)
    WHERE status IN ('RUNNING', 'WAITING_FOR_INPUT');

CREATE INDEX idx_flow_run_status ON flow_run(status);
CREATE INDEX idx_flow_run_expires_at ON flow_run(expires_at) WHERE status IN ('RUNNING', 'WAITING_FOR_INPUT');
