-- Async delays: a run can be parked until resume_at, then a scheduled poller wakes it.
ALTER TABLE flow_run ADD COLUMN resume_at TIMESTAMP;
CREATE INDEX idx_flow_run_resume_at ON flow_run(resume_at)
    WHERE status = 'WAITING_DELAY';

-- tagUser action: free-form labels per conversation.
ALTER TABLE conversation ADD COLUMN tags JSONB NOT NULL DEFAULT '[]'::jsonb;
