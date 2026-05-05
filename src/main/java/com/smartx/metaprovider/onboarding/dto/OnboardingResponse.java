package com.smartx.metaprovider.onboarding.dto;

import com.smartx.metaprovider.domain.OnboardingStatus;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
public class OnboardingResponse {
    private UUID onboardingId;
    private String wabaId;
    private OnboardingStatus status;
    private Instant updatedAt;
    // Admin-only fields
    private String errorDetail;
    private Integer retryCount;
    /**
     * For invited owners completing embedded signup: a fresh JWT scoped to the
     * newly attached WABA. Frontend swaps this in so subsequent calls carry the
     * right wabaId without forcing a re-login. Null for self-service signups
     * (their existing JWT already has the wabaId).
     */
    private String refreshedToken;
}
