package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.exception.DuplicateRegistrationException;
import com.smartx.metaprovider.onboarding.OnboardingService;
import com.smartx.metaprovider.onboarding.dto.OnboardingCallbackRequest;
import com.smartx.metaprovider.repository.*;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 9: Duplicate Phone Registration Treated as Success
 * Validates: Requirements 5.3
 *
 * For any phone registration request where Meta returns "already_registered",
 * the system must advance onboarding status to PHONE_REGISTERED without error.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class PhoneRegistrationServiceTest {

    @Autowired
    private OnboardingService onboardingService;

    @Autowired
    private OnboardingRecordRepository onboardingRecordRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private IdempotencyRecordRepository idempotencyRecordRepository;

    @MockBean
    private MetaApiClient metaApiClient;

    // Property 9: DuplicateRegistrationException is treated as success
    @Property(tries = 30)
    void duplicatePhoneRegistrationAdvancesStatusToPhoneRegistered(
            @ForAll @NotBlank @StringLength(min = 3, max = 30) String phoneNumberId) {

        // Arrange: token exchange succeeds, phone registration throws duplicate
        BusinessTokenDto tokenDto = new BusinessTokenDto();
        tokenDto.setAccessToken("mock-token-" + UUID.randomUUID());
        tokenDto.setTokenType("Bearer");
        when(metaApiClient.exchangeToken(any(), any())).thenReturn(tokenDto);

        doThrow(new DuplicateRegistrationException("Phone already registered: " + phoneNumberId))
                .when(metaApiClient).registerPhoneNumber(any(), any());

        doNothing().when(metaApiClient).subscribeWebhook(any(), any(), any(), any());

        String wabaId = "waba-dup-" + System.nanoTime();
        OnboardingCallbackRequest request = new OnboardingCallbackRequest();
        request.setWabaId(wabaId);
        request.setPhoneNumberId(phoneNumberId);
        request.setCode("code-" + UUID.randomUUID());
        request.setBusinessName("Dup Test Business");

        // Act: must not throw
        assertThatNoException()
                .isThrownBy(() -> onboardingService.initiateOnboarding(request, null));

        // Assert: onboarding completed (not failed)
        OnboardingRecord record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId)
                .orElseThrow();

        assertThat(record.getStatus())
                .as("Duplicate phone registration must result in COMPLETED status, not failure")
                .isIn(OnboardingStatus.PHONE_REGISTERED,
                      OnboardingStatus.WEBHOOK_SUBSCRIBED,
                      OnboardingStatus.COMPLETED);

        assertThat(record.getStatus())
                .as("Status must NOT be PHONE_REGISTRATION_FAILED")
                .isNotEqualTo(OnboardingStatus.PHONE_REGISTRATION_FAILED);

        // Cleanup
        onboardingRecordRepository.delete(record);
        customerRepository.findByWabaId(wabaId).ifPresent(customerRepository::delete);
    }
}
