-- Per-WABA fallback message for when an inbound text doesn't match any workflow
-- trigger and the conversation is still bot-handled. Lets the bot say something
-- helpful instead of going silent when the user goes off-script.
ALTER TABLE customer ADD COLUMN fallback_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE customer ADD COLUMN fallback_message TEXT;
