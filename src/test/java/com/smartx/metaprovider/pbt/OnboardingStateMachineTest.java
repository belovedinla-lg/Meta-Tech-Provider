package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.meta.exception.TokenExpiredException;
import com.smartx.metaprovider.onboarding.OnboardingService;
import com.smartx.metaprovider.onboarding.dto.OnboardingCallbackRequest;
import com.smartx.metaprovider.repository.*;
import net.jqwik.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 10: Onboarding Status Reflects Most Recent Pipeline Step
 * Validates: Requirements 8.2, 8.3
 *
 * After each state transition, OnboardingRecord.status must equal the most
 * recently completed (or failed) pipeline step, and the DB write must occur
 * before the method returns.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class OnboardingStateMachineTest {

    @Autowired
    private OnboardingService onboardingService;

    @Autowired
    private OnboardingRecordRepository onboardingRecordRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @MockBean
    private MetaApiClient metaApiClient;

    // Property 10a: Happy path ends in COMPLETED
    @Property(tries = 20)
    void happyPathAlwaysEndsInCompleted() {
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("token-" + UUID.randomUUID());
        tokenDto.setTokenType("Bearer");
        when(metaApiClient.exchangeToken(any(), any())).thenReturn(tokenDto);
        doNothing().when(metaApiClient).registerPhoneNumber(any(), any());
        doNothing().when(metaApiClient).subscribeWebhook(any(), any(), any(), any());

        String wabaId = "waba-sm-happy-" + System.nanoTime();
        OnboardingCallbackRequest request = buildRequest(wabaId);

        onboardingService.initiateOnboarding(request, null);

        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId).orElseThrow();

        assertThat(record.getStatus())
                .as("Happy path must result in COMPLETED status")
                .isEqualTo(OnboardingStatus.COMPLETED);

        cleanup(wabaId, record);
    }

    // Property 10b: Token expiry always results in TOKEN_EXCHANGE_FAILED
    @Property(tries = 20)
    void tokenExpiryAlwaysResultsInTokenExchangeFailed() {
        when(metaApiClient.exchangeToken(any(), any()))
                .thenThrow(new TokenExpiredException("Token expired"));

        String wabaId = "waba-sm-expired-" + System.nanoTime();
        OnboardingCallbackRequest request = buildRequest(wabaId);

        assertThatThrownBy(() -> onboardingService.initiateOnboarding(request, null))
                .isInstanceOf(TokenExpiredException.class);

        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId).orElseThrow();

        assertThat(record.getStatus())
                .as("Token expiry must result in TOKEN_EXCHANGE_FAILED status persisted to DB")
                .isEqualTo(OnboardingStatus.TOKEN_EXCHANGE_FAILED);

        cleanup(wabaId, record);
    }

    // Property 10c: Webhook subscription failure results in WEBHOOK_SUBSCRIPTION_FAILED
    @Property(tries = 20)
    void webhookFailureAlwaysResultsInWebhookSubscriptionFailed() {
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("token-" + UUID.randomUUID());
        tokenDto.setTokenType("Bearer");
        when(metaApiClient.exchangeToken(any(), any())).thenReturn(tokenDto);
        doNothing().when(metaApiClient).registerPhoneNumber(any(), any());
        doThrow(new MetaApiException("Webhook subscription failed", 502))
                .when(metaApiClient).subscribeWebhook(any(), any(), any(), any());

        String wabaId = "waba-sm-wh-fail-" + System.nanoTime();
        OnboardingCallbackRequest request = buildRequest(wabaId);

        assertThatThrownBy(() -> onboardingService.initiateOnboarding(request, null))
                .isInstanceOf(MetaApiException.class);

        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId).orElseThrow();

        assertThat(record.getStatus())
                .as("Webhook failure must result in WEBHOOK_SUBSCRIPTION_FAILED persisted to DB")
                .isEqualTo(OnboardingStatus.WEBHOOK_SUBSCRIPTION_FAILED);

        cleanup(wabaId, record);
    }

    // Property 10d: Status is always one of the valid enum values
    @Property(tries = 20)
    void statusIsAlwaysAValidEnumValue() {
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("token-" + UUID.randomUUID());
        tokenDto.setTokenType("Bearer");
        when(metaApiClient.exchangeToken(any(), any())).thenReturn(tokenDto);
        doNothing().when(metaApiClient).registerPhoneNumber(any(), any());
        doNothing().when(metaApiClient).subscribeWebhook(any(), any(), any(), any());

        String wabaId = "waba-sm-valid-" + System.nanoTime();
        onboardingService.initiateOnboarding(buildRequest(wabaId), null);

        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId).orElseThrow();

        assertThat(record.getStatus())
                .as("Status must be a valid OnboardingStatus enum value")
                .isNotNull()
                .isIn(OnboardingStatus.values());

        cleanup(wabaId, record);
    }

    private OnboardingCallbackRequest buildRequest(String wabaId) {
        OnboardingCallbackRequest req = new OnboardingCallbackRequest();
        req.setWabaId(wabaId);
        req.setPhoneNumberId("phone-" + System.nanoTime());
        req.setCode("code-" + UUID.randomUUID());
        req.setBusinessName("State Machine Test");
        return req;
    }

    private void cleanup(String wabaId, OnboardingRecord record) {
        onboardingRecordRepository.delete(record);
        customerRepository.findByWabaId(wabaId).ifPresent(customerRepository::delete);
    }
}
