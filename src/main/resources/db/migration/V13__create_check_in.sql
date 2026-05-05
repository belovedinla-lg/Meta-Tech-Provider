-- Field-agent check-ins captured by the agent-check-in flow template (locationPicker → apiRequest).
-- One row per check-in. Customer is derived from waba_id at insert time.
CREATE TABLE check_in (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id   UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id       VARCHAR(100) NOT NULL,
    agent_phone   VARCHAR(50) NOT NULL,
    latitude      DOUBLE PRECISION NOT NULL,
    longitude     DOUBLE PRECISION NOT NULL,
    address       TEXT,
    location_name TEXT,
    notes         TEXT,
    created_at    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_check_in_waba_created   ON check_in(waba_id, created_at DESC);
CREATE INDEX idx_check_in_agent_created  ON check_in(agent_phone, created_at DESC);
