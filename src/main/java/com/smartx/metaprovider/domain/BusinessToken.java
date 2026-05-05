package com.smartx.metaprovider.domain;

import com.smartx.metaprovider.security.TokenEncryptionConverter;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "business_token")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BusinessToken {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Convert(converter = TokenEncryptionConverter.class)
    @Column(name = "access_token", nullable = false)
    private String accessToken;

    @Column(name = "token_type", nullable = false)
    @Builder.Default
    private String tokenType = "Bearer";

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Override
    public String toString() {
        return "BusinessToken{id=" + id + ", accessToken=[REDACTED]}";
    }
}
