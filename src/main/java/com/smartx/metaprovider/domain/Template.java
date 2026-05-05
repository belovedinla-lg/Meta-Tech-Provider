package com.smartx.metaprovider.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "template",
        uniqueConstraints = @UniqueConstraint(columnNames = {"waba_id", "name", "language_code"}))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Template {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(name = "waba_id", nullable = false)
    private String wabaId;

    @Column(nullable = false)
    private String name;

    @Column(name = "language_code", nullable = false)
    private String languageCode;

    @Column(nullable = false)
    private String category;

    @Column(name = "body_text", nullable = false, columnDefinition = "TEXT")
    private String bodyText;

    @Column(name = "header_text", columnDefinition = "TEXT")
    private String headerText;

    /** TEXT, IMAGE, VIDEO, DOCUMENT — null when no header. */
    @Column(name = "header_format", length = 20)
    private String headerFormat;

    @Column(name = "footer_text", length = 60)
    private String footerText;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private java.util.List<java.util.Map<String, Object>> buttons;

    /**
     * Carousel cards (Marketing templates only). Each card is:
     *   { headerFormat: "IMAGE", headerHandle: "...", bodyText: "...",
     *     buttons: [{type, text, url?}] }
     * Null/empty when this isn't a carousel template.
     */
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private java.util.List<java.util.Map<String, Object>> cards;

    // ── Authentication category ─────────────────────────────────────────────
    /** "For your security, do not share this code." disclaimer toggle. */
    @Column(name = "add_security_recommendation")
    private Boolean addSecurityRecommendation;

    /** 1–90 minutes; renders as "This code expires in N minutes." */
    @Column(name = "code_expiration_minutes")
    private Integer codeExpirationMinutes;

    /** Label for the COPY_CODE OTP button (default "Copy code"). */
    @Column(name = "otp_button_text", length = 25)
    private String otpButtonText;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "variable_examples", columnDefinition = "jsonb")
    private java.util.List<String> variableExamples;

    @Column(name = "meta_template_id")
    private String metaTemplateId;

    @Column(name = "meta_status")
    private String metaStatus;

    @Column(name = "meta_rejection_reason", columnDefinition = "TEXT")
    private String metaRejectionReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
