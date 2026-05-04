package com.smartx.metaprovider.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "api_key")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApiKey {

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

    /** First 12 chars of the issued token, e.g. "wsk_a1b2c3d4". Used for UI display + lookup. */
    @Column(name = "key_prefix", nullable = false, unique = true)
    private String keyPrefix;

    /** SHA-256 hex of the FULL token. Verified on every API call. */
    @Column(name = "key_hash", nullable = false)
    private String keyHash;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id")
    private AppUser createdByUser;

    /** Null = active. Set the first time it's revoked; never cleared. */
    @Column(name = "revoked_at")
    private Instant revokedAt;
}
