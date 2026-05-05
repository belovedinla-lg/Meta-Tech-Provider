-- Carousel templates: an array of up to 10 card definitions persisted alongside
-- the parent template. Each card has its own image (handle), body, and buttons.
-- Marketing-only per Meta; other categories ignore it.
ALTER TABLE template ADD COLUMN cards JSONB;
