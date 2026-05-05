-- Geofences are simple circles (center + radius). Polygons can come later if needed.
-- A check-in is "OK" if it falls inside ANY geofence whose agent_phone matches
-- (or is NULL = applies to all agents). Otherwise OUT_OF_ZONE. NO_RULE means no
-- geofences exist for the WABA, so we don't alert.
CREATE TABLE geofence (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     UUID NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
    waba_id         VARCHAR(100) NOT NULL,
    name            VARCHAR(255) NOT NULL,
    agent_phone     VARCHAR(50),
    center_lat      DOUBLE PRECISION NOT NULL,
    center_lng      DOUBLE PRECISION NOT NULL,
    radius_meters   INTEGER NOT NULL CHECK (radius_meters > 0),
    created_at      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_geofence_waba_agent ON geofence(waba_id, agent_phone);

-- Per-check-in evaluation result. Nullable so historical rows stay NULL until re-evaluated.
ALTER TABLE check_in ADD COLUMN status               VARCHAR(20);
ALTER TABLE check_in ADD COLUMN distance_meters      INTEGER;
ALTER TABLE check_in ADD COLUMN matched_geofence_id  UUID REFERENCES geofence(id) ON DELETE SET NULL;
