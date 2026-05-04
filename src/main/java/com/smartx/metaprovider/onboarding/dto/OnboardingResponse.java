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
}
