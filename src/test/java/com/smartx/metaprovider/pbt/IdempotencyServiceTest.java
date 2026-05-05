package com.smartx.metaprovider.pbt;

// Feature: meta-whatsapp-tech-provider, Property 2: Idempotency — Repeated Requests Return Identical Responses

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.onboarding.OnboardingService;
import com.smartx.metaprovider.onboarding.dto.OnboardingCallbackRequest;
import com.smartx.metaprovider.onboarding.dto.OnboardingResponse;
import com.smartx.metaprovider.repository.*;
import com.smartx.metaprovider.security.JwtTokenProvider;
import net.jqwik.api.*;
import net.jqwik.api.constraints.AlphaChars;
import net.jqwik.api.constraints.StringLength;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 2: Idempotency — Repeated Requests Return Identical Responses
 * Validates: Requirements 7.6, 18.2
 *
 * For any onboarding request with an Idempotency-Key, submitting the same
 * request twice must return identical responses and execute the pipeline once.
 */
class IdempotencyServiceTest {

    @Provide
    Arbitrary<UUID> uuids() {
        return Arbitraries.create(UUID::randomUUID);
    }

    /**
     * Property 2: Idempotency — Repeated Requests Return Identical Responses
     * Validates: Requirements 7.6, 18.2
     *
     * For any arbitrary wabaId, phoneNumberId, code, and UUID idempotency key,
     * submitting the same onboarding request twice must:
     * 1. Return a response with identical wabaId and onboardingId on the second call
     * 2. NOT re-execute the onboarding pipeline (executeOnboardingPipeline called exactly once total)
     */
    @Property(tries = 100)
    void sameIdempotencyKeyReturnsSameResponseAndPipelineCalledOnce(
            @ForAll @AlphaChars @StringLength(min = 4, max = 20) String wabaIdSuffix,
            @ForAll @AlphaChars @StringLength(min = 4, max = 20) String phoneIdSuffix,
            @ForAll @AlphaChars @StringLength(min = 4, max = 20) String codeSuffix,
            @ForAll("uuids") UUID idempotencyKey) {

        // Feature: meta-whatsapp-tech-provider, Property 2: Idempotency — Repeated Requests Return Identical Responses

        // --- Initialize mocks fresh for each property trial ---
        CustomerRepository customerRepository = mock(CustomerRepository.class);
        BusinessTokenRepository businessTokenRepository = mock(BusinessTokenRepository.class);
        OnboardingRecordRepository onboardingRecordRepository = mock(OnboardingRecordRepository.class);
        OnboardingEventLogRepository onboardingEventLogRepository = mock(OnboardingEventLogRepository.class);
        IdempotencyRecordRepository idempotencyRecordRepository = mock(IdempotencyRecordRepository.class);
        MetaApiClient metaApiClient = mock(MetaApiClient.class);

        AppProperties appProperties = buildAppProperties();
        AppUserRepository appUserRepository = mock(AppUserRepository.class);
        JwtTokenProvider jwtTokenProvider = mock(JwtTokenProvider.class);
        OnboardingService onboardingService = new OnboardingService(
                customerRepository, businessTokenRepository, onboardingRecordRepository,
                onboardingEventLogRepository, idempotencyRecordRepository,
                appUserRepository, jwtTokenProvider, metaApiClient, appProperties);

        String wabaId = "waba-" + wabaIdSuffix;
        String phoneNumberId = "phone-" + phoneIdSuffix;
        String code = "code-" + codeSuffix;
        String keyStr = idempotencyKey.toString();

        // Shared state: idempotency record stored after first call
        IdempotencyRecord[] storedRecord = {null};

        // Idempotency lookup: empty on first call, returns stored record on second
        when(idempotencyRecordRepository.findByIdempotencyKeyAndExpiresAtAfter(eq(keyStr), any(Instant.class)))
                .thenAnswer(inv -> storedRecord[0] != null ? Optional.of(storedRecord[0]) : Optional.empty());

        // No completed record (no duplicate)
        when(onboardingRecordRepository.existsByWabaIdAndStatus(eq(wabaId), eq(OnboardingStatus.COMPLETED)))
                .thenReturn(false);

        // Customer
        Customer customer = Customer.builder()
                .wabaId(wabaId).phoneNumberId(phoneNumberId).businessName("Test").status(CustomerStatus.PENDING)
                .build();
        when(customerRepository.findByWabaId(wabaId)).thenReturn(Optional.of(customer));

        // OnboardingRecord with stable UUID
        UUID recordId = UUID.randomUUID();
        OnboardingRecord onboardingRecord = OnboardingRecord.builder()
                .id(recordId).customer(customer).wabaId(wabaId)
                .status(OnboardingStatus.INITIATED).idempotencyKey(keyStr).updatedAt(Instant.now())
                .build();
        when(onboardingRecordRepository.save(any(OnboardingRecord.class))).thenReturn(onboardingRecord);

        // MetaApiClient stubs
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("mock-token");
        tokenDto.setTokenType("Bearer");
        when(metaApiClient.exchangeToken(anyString(), anyString())).thenReturn(tokenDto);
        doNothing().when(metaApiClient).registerPhoneNumber(anyString(), anyString());
        doNothing().when(metaApiClient).subscribeWebhook(anyString(), anyString(), anyString(), anyString());

        // BusinessToken and Customer saves
        when(businessTokenRepository.save(any(BusinessToken.class))).thenAnswer(inv -> inv.getArgument(0));
        when(customerRepository.save(any(Customer.class))).thenAnswer(inv -> inv.getArgument(0));

        // EventLog save
        when(onboardingEventLogRepository.save(any(OnboardingEventLog.class))).thenAnswer(inv -> inv.getArgument(0));

        // IdempotencyRecord save — capture stored record
        when(idempotencyRecordRepository.save(any(IdempotencyRecord.class))).thenAnswer(inv -> {
            storedRecord[0] = inv.getArgument(0);
            return storedRecord[0];
        });

        // Second call: return cached onboarding record
        when(onboardingRecordRepository.findTopByWabaIdOrderByCreatedAtDesc(wabaId))
                .thenReturn(Optional.of(onboardingRecord));

        OnboardingCallbackRequest request = new OnboardingCallbackRequest();
        request.setWabaId(wabaId);
        request.setPhoneNumberId(phoneNumberId);
        request.setCode(code);
        request.setBusinessName("Idempotency Test Business");

        // Act: first call — pipeline should execute
        OnboardingResponse first = onboardingService.initiateOnboarding(request, keyStr);

        // Act: second call with same idempotency key — pipeline must NOT re-execute
        OnboardingResponse second = onboardingService.initiateOnboarding(request, keyStr);

        // Assert: second response has identical wabaId and onboardingId as first
        assertThat(second.getWabaId())
                .as("Second response wabaId must match first response wabaId")
                .isEqualTo(first.getWabaId());
        assertThat(second.getOnboardingId())
                .as("Second response onboardingId must match first response onboardingId")
                .isEqualTo(first.getOnboardingId());

        // Assert: pipeline was NOT re-executed on second call (exchangeToken is the first pipeline step)
        verify(metaApiClient, times(1)).exchangeToken(anyString(), anyString());
    }

    private AppProperties buildAppProperties() {
        AppProperties props = new AppProperties();
        AppProperties.Meta meta = new AppProperties.Meta();
        meta.setWebhookUrl("https://example.com/webhook");
        meta.setWebhookVerifyToken("verify-token");
        props.setMeta(meta);
        return props;
    }
}
