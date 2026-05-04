-- Singleton table for email transport configuration. Lets admins switch SMTP /
-- SendGrid / disabled from the UI without editing .env + restart.
-- Passwords are stored encrypted via the existing TokenEncryptionConverter.
CREATE TABLE email_settings (
    id                            INTEGER PRIMARY KEY CHECK (id = 1),
    transport                     VARCHAR(20) NOT NULL DEFAULT 'NONE',
    smtp_host                     VARCHAR(255),
    smtp_port                     INTEGER DEFAULT 587,
    smtp_username                 VARCHAR(255),
    smtp_password_encrypted       TEXT,
    smtp_start_tls                BOOLEAN DEFAULT TRUE,
    sendgrid_api_key_encrypted    TEXT,
    from_address                  VARCHAR(255),
    from_name                     VARCHAR(255),
    updated_at                    TIMESTAMP NOT NULL DEFAULT now(),
    updated_by_user_id            UUID REFERENCES app_user(id) ON DELETE SET NULL
);

-- Seed the singleton row with NONE so reads always succeed.
INSERT INTO email_settings (id, transport) VALUES (1, 'NONE');
