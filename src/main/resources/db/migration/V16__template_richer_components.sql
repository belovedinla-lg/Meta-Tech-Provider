-- Richer template components: optional TEXT header, optional footer, optional buttons.
-- buttons is an array of objects: [{type:"QUICK_REPLY", text:"..."}, {type:"URL", text:"...", url:"..."}, ...]
-- variable_examples is a list of sample values for {{1}}, {{2}}… used when submitting to Meta.
ALTER TABLE template ADD COLUMN header_text         TEXT;
ALTER TABLE template ADD COLUMN footer_text         VARCHAR(60);
ALTER TABLE template ADD COLUMN buttons             JSONB;
ALTER TABLE template ADD COLUMN variable_examples   JSONB;
