package com.smartx.metaprovider.onboarding.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class OnboardingCallbackRequest {

    @NotBlank(message = "wabaId is required")
    private String wabaId;

    @NotBlank(message = "phoneNumberId is required")
    private String phoneNumberId;

    @NotBlank(message = "code is required")
    private String code;

    private String businessName;
}
