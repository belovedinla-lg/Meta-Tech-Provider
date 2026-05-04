package com.smartx.metaprovider.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "impersonation_event")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ImpersonationEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "admin_email", nullable = false)
    private String adminEmail;

    @Column(name = "target_waba_id", nullable = false)
    private String targetWabaId;

    @Column(name = "target_business_name")
    private String targetBusinessName;

    @Column(name = "started_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant startedAt = Instant.now();

    /** Null = session still open (admin hasn't clicked Stop, JWT may or may not have expired). */
    @Column(name = "ended_at")
    private Instant endedAt;

    /** STOPPED, EXPIRED, or null while open. */
    @Column(name = "end_reason", length = 20)
    private String endReason;

    @Column(name = "ip_address", length = 64)
    private String ipAddress;

    @Column(name = "user_agent", columnDefinition = "TEXT")
    private String userAgent;
}
