package com.smartx.metaprovider.domain;

import com.smartx.metaprovider.security.TokenEncryptionConverter;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * Singleton row (id is always 1, enforced by DB CHECK constraint).
 * Holds the email transport admins configure from the UI. Falls back to
 * AppProperties when transport is NONE / unset.
 */
@Entity
@Table(name = "email_settings")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class EmailSettings {

    @Id
    private Integer id;

    /** SMTP, SENDGRID, or NONE. */
    @Column(nullable = false, length = 20)
    private String transport;

    @Column(name = "smtp_host")
    private String smtpHost;

    @Column(name = "smtp_port")
    private Integer smtpPort;

    @Column(name = "smtp_username")
    private String smtpUsername;

    @Convert(converter = TokenEncryptionConverter.class)
    @Column(name = "smtp_password_encrypted", columnDefinition = "TEXT")
    private String smtpPassword;

    @Column(name = "smtp_start_tls")
    private Boolean smtpStartTls;

    @Convert(converter = TokenEncryptionConverter.class)
    @Column(name = "sendgrid_api_key_encrypted", columnDefinition = "TEXT")
    private String sendgridApiKey;

    @Column(name = "from_address")
    private String fromAddress;

    @Column(name = "from_name")
    private String fromName;

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    @Column(name = "updated_by_user_id")
    private UUID updatedByUserId;
}
