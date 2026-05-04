-- Track which kind of header a template has so we can render it correctly and
-- require the right kind of media when sending. Null = no header.
ALTER TABLE template ADD COLUMN header_format VARCHAR(20);
