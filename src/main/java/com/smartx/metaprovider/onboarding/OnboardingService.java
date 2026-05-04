package com.smartx.metaprovider.onboarding;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.exception.DuplicateRegistrationException;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.meta.exception.TokenExpiredException;
import com.smartx.metaprovider.onboarding.dto.OnboardingCallbackRequest;
import com.smartx.metaprovider.onboarding.dto.OnboardingResponse;
import com.smartx.metaprovider.onboarding.exception.DuplicateOnboardingException;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class OnboardingService {

    private final CustomerRepository customerRepository;
    private final BusinessTokenRepository businessTokenRepository;
    private final OnboardingRecordRepository onboardingRecordRepository;
    private final OnboardingEventLogRepository onboardingEventLogRepository;
    private final IdempotencyRecordRepository idempotencyRecordRepository;
    private final MetaApiClient metaApiClient;
    private final AppProperties appProperties;

    @Transactional
    public OnboardingResponse initiateOnboarding(OnboardingCallbackRequest request, String idempotencyKey) {
        // Idempotency check
        if (idempotencyKey != null) {
            var existing = idempotencyRecordRepository
                    .findByIdempotencyKeyAndExpiresAtAfter(idempotencyKey, Instant.now());
            if (existing.isPresent()) {
                log.info("Returning cached response for idempotency key: {}", idempotencyKey);
                var record = onboardingRecordRepository
                        .findTopByWabaIdOrderByCreatedAtDesc(request.getWabaId())
                        .orElseThrow(() -> new ResourceNotFoundException("Onboarding record not found"));
                return toResponse(record, true);
            }
        }

        // Duplicate check
        if (onboardingRecordRepository.existsByWabaIdAndStatus(request.getWabaId(), OnboardingStatus.COMPLETED)) {
            if (idempotencyKey == null) {
                throw new DuplicateOnboardingException(request.getWabaId());
            }
        }

        // Create or find customer
        Customer customer = customerRepository.findByWabaId(request.getWabaId())
                .orElseGet(() -> customerRepository.save(Customer.builder()
                        .businessName(request.getBusinessName() != null ? request.getBusinessName() : "Unknown")
                        .wabaId(request.getWabaId())
                        .phoneNumberId(request.getPhoneNumberId())
                        .status(CustomerStatus.PENDING)
                        .build()));

        // Create onboarding record
        OnboardingRecord record = onboardingRecordRepository.save(OnboardingRecord.builder()
                .customer(customer)
                .wabaId(request.getWabaId())
                .status(OnboardingStatus.INITIATED)
                .idempotencyKey(idempotencyKey)
                .build());

        logEvent(request.getWabaId(), "SIGNUP_INITIATED", EventOutcome.SUCCESS, null);

        // Execute pipeline
        executeOnboardingPipeline(record, request.getCode(), request.getPhoneNumberId());

        OnboardingResponse response = toResponse(record, true);

        // Store idempotency record
        if (idempotencyKey != null) {
            idempotencyRecordRepository.save(IdempotencyRecord.builder()
                    .idempotencyKey(idempotencyKey)
                    .responseBody(record.getId().toString())
                    .expiresAt(Instant.now().plusSeconds(86400))
                    .build());
        }

        return response;
    }

    private void executeOnboardingPipeline(OnboardingRecord record, String code, String phoneNumberId) {
        String wabaId = record.getWabaId();

        // Step 1: Token exchange
        logEvent(wabaId, "TOKEN_EXCHANGE_ATTEMPTED", EventOutcome.SUCCESS, null);
        try {
            BusinessTokenDto tokenDto = metaApiClient.exchangeToken(code, wabaId);
            BusinessToken token = BusinessToken.builder()
                    .customer(record.getCustomer())
                    .accessToken(tokenDto.getAccessToken())
                    .tokenType(tokenDto.getTokenType())
                    .build();
            businessTokenRepository.save(token);
            updateStatus(record, OnboardingStatus.TOKEN_EXCHANGED, null);
            logEvent(wabaId, "TOKEN_EXCHANGE_SUCCEEDED", EventOutcome.SUCCESS, null);

            // Best-effort: capture FB email so admin invite UI can pre-fill it later.
            String fbEmail = metaApiClient.fetchUserEmail(tokenDto.getAccessToken());
            if (fbEmail != null) {
                record.getCustomer().setFbEmail(fbEmail);
                customerRepository.save(record.getCustomer());
            }

            // Best-effort: backfill the WABA's display name. The frontend often doesn't
            // know it at signup time, so we fall through to fetching from Meta here.
            // Only overwrite the placeholder "Unknown" — never clobber a real name.
            if ("Unknown".equals(record.getCustomer().getBusinessName())) {
                String fetchedName = metaApiClient.fetchBusinessName(wabaId, tokenDto.getAccessToken());
                if (fetchedName != null) {
                    record.getCustomer().setBusinessName(fetchedName);
                    customerRepository.save(record.getCustomer());
                    log.info("[ONBOARDING] business_name backfilled for wabaId={}: {}", wabaId, fetchedName);
                }
            }

            // Step 2: Phone registration
            logEvent(wabaId, "PHONE_REGISTRATION_ATTEMPTED", EventOutcome.SUCCESS, null);
            try {
                metaApiClient.registerPhoneNumber(phoneNumberId, tokenDto.getAccessToken());
            } catch (DuplicateRegistrationException e) {
                log.info("Phone number already registered for wabaId={}, treating as success", wabaId);
            }
            updateStatus(record, OnboardingStatus.PHONE_REGISTERED, null);
            logEvent(wabaId, "PHONE_REGISTRATION_SUCCEEDED", EventOutcome.SUCCESS, null);

            // Step 3: Webhook subscription
            logEvent(wabaId, "WEBHOOK_SUBSCRIPTION_ATTEMPTED", EventOutcome.SUCCESS, null);
            try {
                metaApiClient.subscribeWebhook(wabaId, tokenDto.getAccessToken(),
                        appProperties.getMeta().getWebhookUrl(),
                        appProperties.getMeta().getWebhookVerifyToken());
                updateStatus(record, OnboardingStatus.WEBHOOK_SUBSCRIBED, null);
                logEvent(wabaId, "WEBHOOK_SUBSCRIPTION_SUCCEEDED", EventOutcome.SUCCESS, null);
            } catch (MetaApiException e) {
                updateStatus(record, OnboardingStatus.WEBHOOK_SUBSCRIPTION_FAILED, e.getMessage());
                logEvent(wabaId, "WEBHOOK_SUBSCRIPTION_FAILED", EventOutcome.FAILURE, e.getMessage());
                throw e;
            }

            // Complete
            updateStatus(record, OnboardingStatus.COMPLETED, null);
            record.getCustomer().setStatus(CustomerStatus.ACTIVE);
            customerRepository.save(record.getCustomer());
            logEvent(wabaId, "ONBOARDING_COMPLETED", EventOutcome.SUCCESS, null);

        } catch (TokenExpiredException e) {
            updateStatus(record, OnboardingStatus.TOKEN_EXCHANGE_FAILED, e.getMessage());
            logEvent(wabaId, "TOKEN_EXCHANGE_FAILED", EventOutcome.FAILURE, e.getMessage());
            throw e;
        } catch (MetaApiException e) {
            if (record.getStatus() == OnboardingStatus.TOKEN_EXCHANGED) {
                updateStatus(record, OnboardingStatus.PHONE_REGISTRATION_FAILED, e.getMessage());
                logEvent(wabaId, "PHONE_REGISTRATION_FAILED", EventOutcome.FAILURE, e.getMessage());
            }
            throw e;
        }
    }

    private void updateStatus(OnboardingRecord record, OnboardingStatus status, String errorDetail) {
        record.setStatus(status);
        record.setErrorDetail(errorDetail);
        onboardingRecordRepository.save(record);
    }

    private void logEvent(String wabaId, String eventType, EventOutcome outcome, String errorDetail) {
        onboardingEventLogRepository.save(OnboardingEventLog.builder()
                .wabaId(wabaId)
                .eventType(eventType)
                .outcome(outcome)
                .errorDetail(errorDetail)
                .build());
    }

    public OnboardingResponse getStatus(String wabaId, boolean isAdmin) {
        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId)
                .orElseThrow(() -> new ResourceNotFoundException("No onboarding record found for wabaId: " + wabaId));
        return toResponse(record, isAdmin);
    }

    public Page<OnboardingEventLog> getEventHistory(String wabaId, Pageable pageable) {
        return onboardingEventLogRepository.findByWabaIdOrderByCreatedAtDesc(wabaId, pageable);
    }

    private OnboardingResponse toResponse(OnboardingRecord record, boolean isAdmin) {
        OnboardingResponse.OnboardingResponseBuilder builder = OnboardingResponse.builder()
                .onboardingId(record.getId())
                .wabaId(record.getWabaId())
                .status(record.getStatus())
                .updatedAt(record.getUpdatedAt());
        if (isAdmin) {
            builder.errorDetail(record.getErrorDetail())
                   .retryCount(record.getRetryCount());
        }
        return builder.build();
    }
}
