package com.smartx.metaprovider.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.CustomerStatus;
import com.smartx.metaprovider.domain.TriggerType;
import com.smartx.metaprovider.flowbuilder.dto.WorkflowRequest;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import com.smartx.metaprovider.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration Test 15.4: RBAC Enforcement
 * Requirements: 19.1–19.6
 *
 * Tests:
 * 1. BUSINESS_CUSTOMER cannot access other WABA resources (403)
 * 2. ADMIN can access all WABA resources
 * 3. BUSINESS_CUSTOMER can access own WABA resources
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RbacEnforcementIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private WorkflowRepository workflowRepository;

    @Test
    void businessCustomer_cannotAccessOtherWabaOnboardingStatus() throws Exception {
        String wabaOwn = "waba-rbac-own-" + System.nanoTime();
        String wabaOther = "waba-rbac-other-" + System.nanoTime();

        Customer otherCustomer = customerRepository.save(Customer.builder()
                .businessName("Other Business")
                .wabaId(wabaOther)
                .status(CustomerStatus.ACTIVE)
                .build());

        String token = jwtTokenProvider.generateToken(
                "business-user",
                List.of("BUSINESS_CUSTOMER"),
                wabaOwn
        );

        mockMvc.perform(get("/api/v1/onboarding/" + wabaOther + "/status")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        customerRepository.delete(otherCustomer);
    }

    @Test
    void businessCustomer_cannotCreateWorkflowForOtherWaba() throws Exception {
        String wabaOwn = "waba-rbac-wf-own-" + System.nanoTime();
        String wabaOther = "waba-rbac-wf-other-" + System.nanoTime();

        Customer otherCustomer = customerRepository.save(Customer.builder()
                .businessName("Other WF Business")
                .wabaId(wabaOther)
                .status(CustomerStatus.ACTIVE)
                .build());

        String token = jwtTokenProvider.generateToken(
                "business-user-wf",
                List.of("BUSINESS_CUSTOMER"),
                wabaOwn
        );

        WorkflowRequest request = new WorkflowRequest();
        request.setWabaId(wabaOther); // trying to create for OTHER waba
        request.setName("Unauthorized Workflow");
        request.setTriggerType(TriggerType.MESSAGE_RECEIVED);
        request.setTriggerConfig(Map.of());
        request.setActions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Hi")));

        mockMvc.perform(post("/api/v1/workflows")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());

        customerRepository.delete(otherCustomer);
    }

    @Test
    void admin_canAccessAnyWabaOnboardingStatus() throws Exception {
        String wabaAny = "waba-rbac-admin-" + System.nanoTime();

        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Admin Access Test")
                .wabaId(wabaAny)
                .status(CustomerStatus.ACTIVE)
                .build());

        String adminToken = jwtTokenProvider.generateToken(
                "admin-user",
                List.of("ADMIN"),
                null
        );

        // Admin should get 200 or 404 (not 403)
        mockMvc.perform(get("/api/v1/onboarding/" + wabaAny + "/status")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(result -> {
                    int status = result.getResponse().getStatus();
                    assert status == 200 || status == 404
                            : "Admin must not receive 403, got: " + status;
                });

        customerRepository.delete(customer);
    }

    @Test
    void businessCustomer_canAccessOwnWabaResources() throws Exception {
        String wabaOwn = "waba-rbac-own-access-" + System.nanoTime();

        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Own Access Test")
                .wabaId(wabaOwn)
                .status(CustomerStatus.ACTIVE)
                .build());

        String token = jwtTokenProvider.generateToken(
                "business-user-own",
                List.of("BUSINESS_CUSTOMER"),
                wabaOwn
        );

        // Should get 200 or 404 (not 403)
        mockMvc.perform(get("/api/v1/onboarding/" + wabaOwn + "/status")
                        .header("Authorization", "Bearer " + token))
                .andExpect(result -> {
                    int status = result.getResponse().getStatus();
                    assert status == 200 || status == 404
                            : "BUSINESS_CUSTOMER must not receive 403 for own WABA, got: " + status;
                });

        customerRepository.delete(customer);
    }

    @Test
    void businessCustomer_canCreateWorkflowForOwnWaba() throws Exception {
        String wabaOwn = "waba-rbac-wf-create-" + System.nanoTime();

        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Own WF Create Test")
                .wabaId(wabaOwn)
                .status(CustomerStatus.ACTIVE)
                .build());

        String token = jwtTokenProvider.generateToken(
                "business-user-create",
                List.of("BUSINESS_CUSTOMER"),
                wabaOwn
        );

        WorkflowRequest request = new WorkflowRequest();
        request.setWabaId(wabaOwn);
        request.setName("Own Workflow");
        request.setTriggerType(TriggerType.MESSAGE_RECEIVED);
        request.setTriggerConfig(Map.of());
        request.setActions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Hello")));

        mockMvc.perform(post("/api/v1/workflows")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());

        // Cleanup
        workflowRepository.findByWabaId(wabaOwn, org.springframework.data.domain.Pageable.unpaged())
                .forEach(workflowRepository::delete);
        customerRepository.delete(customer);
    }
}
