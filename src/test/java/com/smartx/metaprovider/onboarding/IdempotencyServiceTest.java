package com.smartx.metaprovider.onboarding;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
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
 */
class IdempotencyServiceTest {

    private CustomerRepository customerRepository;
    private BusinessTokenRepository businessTokenRepository;
    private OnboardingRecordRepository onboardingRecordRepository;
    private OnboardingEventLogRepository onboardingEventLogRepository;
    private IdempotencyRecordRepository idempotencyRecordRepository;
    private MetaApiClient metaApiClient;

    @Provide
    Arbitrary<UUID> uuids() {
        return Arbitraries.create(UUID::randomUUID);
    }

    /**
     * Property 2: Idempotency — Repeated Requests Return Identical Responses
     *
     * For any onboarding request with an Idempotency-Key, submitting the same request
     * a second time must return a response body identical to the first, without
     * re-executing the onboarding pipeline.
     *
     * Validates: Requirements 7.6, 18.2
     */
    @Property(tries = 100)
    void idempotentRequestsReturnIdenticalResponses(
            @ForAll @AlphaChars @StringLength(min = 1, max = 20) String wabaId,
            @ForAll @AlphaChars @StringLength(min = 1, max = 20) String phoneNumberId,
            @ForAll @AlphaChars @StringLength(min = 1, max = 20) String code,
            @ForAll("uuids") UUID idempotencyKey) {

        // Feature: meta-whatsapp-tech-provider, Property 2: Idempotency — Repeated Requests Return Identical Responses

        // --- Initialize mocks fresh for each property trial ---
        customerRepository = mock(CustomerRepository.class);
        businessTokenRepository = mock(BusinessTokenRepository.class);
        onboardingRecordRepository = mock(OnboardingRecordRepository.class);
        onboardingEventLogRepository = mock(OnboardingEventLogRepository.class);
        idempotencyRecordRepository = mock(IdempotencyRecordRepository.class);
        metaApiClient = mock(MetaApiClient.class);

        AppProperties appProperties = buildAppProperties();
        AppUserRepository appUserRepository = mock(AppUserRepository.class);
        JwtTokenProvider jwtTokenProvider = mock(JwtTokenProvider.class);
        OnboardingService service = new OnboardingService(
                customerRepository, businessTokenRepository, onboardingRecordRepository,
                onboardingEventLogRepository, idempotencyRecordRepository,
                appUserRepository, jwtTokenProvider, metaApiClient, appProperties);

        String keyStr = idempotencyKey.toString();

        // Build the request
        OnboardingCallbackRequest request = new OnboardingCallbackRequest();
        request.setWabaId(wabaId);
        request.setPhoneNumberId(phoneNumberId);
        request.setCode(code);

        // Shared state for the idempotency record stored after first call
        IdempotencyRecord[] storedRecord = {null};

        // --- First call setup ---
        // No existing idempotency record on first call
        when(idempotencyRecordRepository.findByIdempotencyKeyAndExpiresAtAfter(eq(keyStr), any(Instant.class)))
                .thenAnswer(inv -> storedRecord[0] != null ? Optional.of(storedRecord[0]) : Optional.empty());

        // No completed record (no duplicate)
        when(onboardingRecordRepository.existsByWabaIdAndStatus(eq(wabaId), eq(OnboardingStatus.COMPLETED)))
                .thenReturn(false);

        // Customer creation
        Customer customer = Customer.builder()
                .wabaId(wabaId)
                .phoneNumberId(phoneNumberId)
                .businessName("Test")
                .status(CustomerStatus.PENDING)
                .build();
        when(customerRepository.findByWabaId(wabaId)).thenReturn(Optional.of(customer));

        // OnboardingRecord save — return a record with a stable UUID
        UUID recordId = UUID.randomUUID();
        OnboardingRecord onboardingRecord = OnboardingRecord.builder()
                .id(recordId)
                .customer(customer)
                .wabaId(wabaId)
                .status(OnboardingStatus.INITIATED)
                .idempotencyKey(keyStr)
                .updatedAt(Instant.now())
                .build();
        when(onboardingRecordRepository.save(any(OnboardingRecord.class))).thenReturn(onboardingRecord);

        // MetaApiClient pipeline mocks
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("access-token");
        tokenDto.setTokenType("bearer");
        when(metaApiClient.exchangeToken(anyString(), anyString())).thenReturn(tokenDto);
        doNothing().when(metaApiClient).registerPhoneNumber(anyString(), anyString());
        doNothing().when(metaApiClient).subscribeWebhook(anyString(), anyString(), anyString(), anyString());

        // BusinessToken save
        when(businessTokenRepository.save(any(BusinessToken.class))).thenAnswer(inv -> inv.getArgument(0));

        // IdempotencyRecord save — capture the stored record
        when(idempotencyRecordRepository.save(any(IdempotencyRecord.class))).thenAnswer(inv -> {
            IdempotencyRecord rec = inv.getArgument(0);
            storedRecord[0] = rec;
            return rec;
        });

        // EventLog save
        when(onboardingEventLogRepository.save(any(OnboardingEventLog.class))).thenAnswer(inv -> inv.getArgument(0));

        // CustomerRepository save (for status update)
        when(customerRepository.save(any(Customer.class))).thenAnswer(inv -> inv.getArgument(0));

        // --- Second call setup: return the cached onboarding record ---
        when(onboardingRecordRepository.findTopByWabaIdOrderByCreatedAtDesc(wabaId))
                .thenReturn(Optional.of(onboardingRecord));

        // --- Execute first call ---
        OnboardingResponse firstResponse = service.initiateOnboarding(request, keyStr);

        // --- Execute second call (idempotency key already stored) ---
        OnboardingResponse secondResponse = service.initiateOnboarding(request, keyStr);

        // Assert: second response body equals first
        assertThat(secondResponse.getOnboardingId())
                .as("Second response onboardingId must equal first")
                .isEqualTo(firstResponse.getOnboardingId());
        assertThat(secondResponse.getWabaId())
                .as("Second response wabaId must equal first")
                .isEqualTo(firstResponse.getWabaId());
        assertThat(secondResponse.getStatus())
                .as("Second response status must equal first")
                .isEqualTo(firstResponse.getStatus());

        // Assert: pipeline (metaApiClient.exchangeToken) was called exactly once — not twice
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
