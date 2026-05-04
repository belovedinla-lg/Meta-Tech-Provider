-- Authentication category templates have a fixed shape (Meta auto-generates the
-- body) and only three knobs: security disclaimer, code expiration, and the OTP
-- button label. Storing them as separate columns keeps queries simple.
ALTER TABLE template ADD COLUMN add_security_recommendation BOOLEAN;
ALTER TABLE template ADD COLUMN code_expiration_minutes     INTEGER;
ALTER TABLE template ADD COLUMN otp_button_text             VARCHAR(25);
