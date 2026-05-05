-- Per-flow fallback. Sent when a flow run is paused on a step that expects a
-- specific input shape (button tap, list pick, location, email/phone) and the
-- user replies with something that doesn't fit. The run stays paused on the
-- same step so the user gets another chance to respond correctly.
ALTER TABLE workflow ADD COLUMN fallback_message TEXT;
