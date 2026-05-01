package com.smartx.metaprovider.onboarding;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.OnboardingEventLog;
import com.smartx.metaprovider.onboarding.dto.OnboardingCallbackRequest;
import com.smartx.metaprovider.onboarding.dto.OnboardingResponse;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/onboarding")
@RequiredArgsConstructor
public class OnboardingController {

    private final OnboardingService onboardingService;
    private final WabaAuthorizationService wabaAuthorizationService;
    private final AppProperties appProperties;

    @GetMapping("/init")
    public ResponseEntity<Map<String, Object>> init() {
        return ResponseEntity.ok(Map.of(
                "appId", appProperties.getMeta().getAppId(),
                "configId", appProperties.getMeta().getConfigId(),
                "permissionScopes", List.of("whatsapp_business_management", "whatsapp_business_messaging")
        ));
    }

    @PostMapping("/callback")
    public ResponseEntity<OnboardingResponse> callback(
            @Valid @RequestBody OnboardingCallbackRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        OnboardingResponse response = onboardingService.initiateOnboarding(request, idempotencyKey);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{wabaId}/status")
    public ResponseEntity<OnboardingResponse> getStatus(@PathVariable String wabaId) {
        wabaAuthorizationService.assertAccess(wabaId);
        boolean isAdmin = wabaAuthorizationService.isAdmin();
        return ResponseEntity.ok(onboardingService.getStatus(wabaId, isAdmin));
    }

    @GetMapping("/{wabaId}/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<OnboardingEventLog>> getEvents(
            @PathVariable String wabaId,
            Pageable pageable) {
        return ResponseEntity.ok(onboardingService.getEventHistory(wabaId, pageable));
    }
}
