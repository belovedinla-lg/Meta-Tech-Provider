package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.CustomerStatus;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.security.JwtTokenProvider;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Feature: meta-whatsapp-tech-provider, Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources
 * Validates: Requirements 7.3, 19.3, 19.5, 8.6
 *
 * For any BUSINESS_CUSTOMER with wabaId=W, any attempt to access resources
 * for a different wabaId W' (W ≠ W') must return HTTP 403 and must not return any data.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RbacAuthorizationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private CustomerRepository customerRepository;

    /**
     * Property 8 (core): For any pair of distinct WABA IDs W and W',
     * a BUSINESS_CUSTOMER authenticated with wabaId=W must receive HTTP 403
     * and no data when accessing the onboarding status endpoint for W'.
     */
    // Feature: meta-whatsapp-tech-provider, Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources
    @Property(tries = 100)
    void businessCustomerCannotAccessOtherWabaOnboardingStatus(
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaW,
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaWPrime) throws Exception {

        // Ensure W and W' are different (W ≠ W')
        Assume.that(!wabaW.equals(wabaWPrime));

        String uniqueW = "rbac-w-" + wabaW + "-" + System.nanoTime();
        String uniqueWPrime = "rbac-wp-" + wabaWPrime + "-" + System.nanoTime();

        // Create a customer for W' so the endpoint can find it
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Other Business")
                .wabaId(uniqueWPrime)
                .status(CustomerStatus.ACTIVE)
                .build());

        try {
            // Generate JWT for BUSINESS_CUSTOMER with wabaId=W
            String token = jwtTokenProvider.generateToken(
                    "user-" + wabaW,
                    List.of("BUSINESS_CUSTOMER"),
                    uniqueW
            );

            // Attempt to access W' resource — must return 403 with no sensitive data
            MvcResult result = mockMvc.perform(get("/api/v1/onboarding/" + uniqueWPrime + "/status")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden())
                    .andReturn();

            // Assert no WABA data is returned in the 403 response body
            String responseBody = result.getResponse().getContentAsString();
            assertThat(responseBody)
                    .as("403 response must not contain the target WABA ID '%s'", uniqueWPrime)
                    .doesNotContain(uniqueWPrime);
            assertThat(responseBody)
                    .as("403 response must not contain onboarding status data")
                    .doesNotContainIgnoringCase("COMPLETED")
                    .doesNotContainIgnoringCase("INITIATED")
                    .doesNotContainIgnoringCase("TOKEN_EXCHANGED");
        } finally {
            customerRepository.delete(customer);
        }
    }

    /**
     * Property 8 (workflows): For any pair of distinct WABA IDs W and W',
     * a BUSINESS_CUSTOMER authenticated with wabaId=W must receive HTTP 403
     * and no workflow data when querying workflows for W'.
     */
    // Feature: meta-whatsapp-tech-provider, Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources
    @Property(tries = 100)
    void businessCustomerCannotAccessOtherWabaWorkflows(
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaW,
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaWPrime) throws Exception {

        // Ensure W and W' are different (W ≠ W')
        Assume.that(!wabaW.equals(wabaWPrime));

        String uniqueW = "rbac-wf-w-" + wabaW + "-" + System.nanoTime();
        String uniqueWPrime = "rbac-wf-wp-" + wabaWPrime + "-" + System.nanoTime();

        // Generate JWT for BUSINESS_CUSTOMER with wabaId=W
        String token = jwtTokenProvider.generateToken(
                "user-wf-" + wabaW,
                List.of("BUSINESS_CUSTOMER"),
                uniqueW
        );

        // Attempt to list workflows for W' — must return 403 with no workflow data
        MvcResult result = mockMvc.perform(get("/api/v1/workflows")
                        .param("wabaId", uniqueWPrime)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andReturn();

        // Assert no workflow data is returned in the 403 response body
        String responseBody = result.getResponse().getContentAsString();
        assertThat(responseBody)
                .as("403 response must not contain workflow data for WABA '%s'", uniqueWPrime)
                .doesNotContain(uniqueWPrime);
    }

    /**
     * Property 8 (events endpoint): For any pair of distinct WABA IDs W and W',
     * a BUSINESS_CUSTOMER authenticated with wabaId=W must receive HTTP 403
     * when accessing the onboarding events endpoint for W'.
     * (Events endpoint is ADMIN-only, so BUSINESS_CUSTOMER always gets 403.)
     */
    // Feature: meta-whatsapp-tech-provider, Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources
    @Property(tries = 100)
    void businessCustomerCannotAccessOtherWabaEvents(
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaW,
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaWPrime) throws Exception {

        // Ensure W and W' are different (W ≠ W')
        Assume.that(!wabaW.equals(wabaWPrime));

        String uniqueW = "rbac-ev-w-" + wabaW + "-" + System.nanoTime();
        String uniqueWPrime = "rbac-ev-wp-" + wabaWPrime + "-" + System.nanoTime();

        // Generate JWT for BUSINESS_CUSTOMER with wabaId=W
        String token = jwtTokenProvider.generateToken(
                "user-ev-" + wabaW,
                List.of("BUSINESS_CUSTOMER"),
                uniqueW
        );

        // Attempt to access W' events — must return 403 (ADMIN-only endpoint)
        MvcResult result = mockMvc.perform(get("/api/v1/onboarding/" + uniqueWPrime + "/events")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andReturn();

        // Assert no event data is returned in the 403 response body
        String responseBody = result.getResponse().getContentAsString();
        assertThat(responseBody)
                .as("403 response must not contain event data for WABA '%s'", uniqueWPrime)
                .doesNotContain(uniqueWPrime);
    }

    /**
     * Complementary: ADMIN can access any WABA's resources (not 403).
     */
    @Property(tries = 30)
    void adminCanAccessAnyWabaStatus(
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String anyWabaId) throws Exception {

        String uniqueWabaId = "admin-rbac-" + anyWabaId + "-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Admin Test Business")
                .wabaId(uniqueWabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        try {
            // Generate JWT for ADMIN (no wabaId restriction)
            String token = jwtTokenProvider.generateToken(
                    "admin-user",
                    List.of("ADMIN"),
                    null
            );

            // Admin should get 200 or 404 (not 403)
            mockMvc.perform(get("/api/v1/onboarding/" + uniqueWabaId + "/status")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(result -> {
                        int status = result.getResponse().getStatus();
                        assertThat(status)
                                .as("Admin must not receive 403, got: %d", status)
                                .isIn(200, 404);
                    });
        } finally {
            customerRepository.delete(customer);
        }
    }

    /**
     * Complementary: BUSINESS_CUSTOMER can access their own WABA (not 403).
     */
    @Property(tries = 30)
    void businessCustomerCanAccessOwnWaba(
            @ForAll @NotBlank @StringLength(min = 3, max = 20) String wabaId) throws Exception {

        String fullWabaId = "own-" + wabaId + "-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Own Business")
                .wabaId(fullWabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        try {
            String token = jwtTokenProvider.generateToken(
                    "user-" + wabaId,
                    List.of("BUSINESS_CUSTOMER"),
                    fullWabaId
            );

            // Should get 200 or 404 (not 403)
            mockMvc.perform(get("/api/v1/onboarding/" + fullWabaId + "/status")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(result -> {
                        int status = result.getResponse().getStatus();
                        assertThat(status)
                                .as("BUSINESS_CUSTOMER must not receive 403 for own WABA, got: %d", status)
                                .isIn(200, 404);
                    });
        } finally {
            customerRepository.delete(customer);
        }
    }
}
