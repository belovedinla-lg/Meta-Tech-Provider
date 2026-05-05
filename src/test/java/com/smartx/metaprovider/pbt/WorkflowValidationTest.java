package com.smartx.metaprovider.pbt;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.CustomerStatus;
import com.smartx.metaprovider.domain.TriggerType;
import com.smartx.metaprovider.flowbuilder.WorkflowService;
import com.smartx.metaprovider.flowbuilder.dto.WorkflowRequest;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import com.smartx.metaprovider.security.JwtTokenProvider;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 5: Workflow Validation Invariant
 * Validates: Requirements 12.2, 12.3, 14.2
 *
 * For any workflow creation or update request, if the triggerType is not one of
 * {KEYWORD_MATCH, MESSAGE_RECEIVED, ACCOUNT_STATUS_CHANGE} or any action.type is
 * not one of {SEND_TEXT_MESSAGE, SEND_TEMPLATE_MESSAGE, WEBHOOK_FORWARD}, the system
 * must return HTTP 400 and must not persist the workflow.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WorkflowValidationTest {

    private static final Set<String> VALID_TRIGGER_TYPES =
            Arrays.stream(TriggerType.values()).map(Enum::name).collect(Collectors.toSet());

    private static final Set<String> VALID_ACTION_TYPES =
            Set.of("SEND_TEXT_MESSAGE", "SEND_TEMPLATE_MESSAGE", "WEBHOOK_FORWARD");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private WorkflowService workflowService;

    @Autowired
    private WorkflowRepository workflowRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    // Property 5a: Invalid action type via HTTP returns 400 and no row is persisted
    @Property(tries = 100)
    void invalidActionTypeViaHttpReturns400AndNothingPersisted(
            @ForAll @NotBlank @StringLength(min = 1, max = 50) String invalidActionType) throws Exception {

        Assume.that(!VALID_ACTION_TYPES.contains(invalidActionType.toUpperCase()));
        Assume.that(!invalidActionType.trim().isEmpty());

        String wabaId = "waba-val-act-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Validation Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        long countBefore = workflowRepository.count();

        Map<String, Object> body = Map.of(
                "wabaId", wabaId,
                "name", "Test Workflow",
                "triggerType", "MESSAGE_RECEIVED",
                "triggerConfig", Map.of(),
                "actions", List.of(Map.of("type", invalidActionType))
        );

        String adminToken = jwtTokenProvider.generateToken("admin", List.of("ADMIN"), null);

        mockMvc.perform(post("/api/v1/workflows")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest());

        assertThat(workflowRepository.count())
                .as("No workflow row must be persisted for invalid action type")
                .isEqualTo(countBefore);

        customerRepository.delete(customer);
    }

    // Property 5b: Invalid trigger type string via HTTP returns 400 and no row is persisted
    @Property(tries = 100)
    void invalidTriggerTypeViaHttpReturns400AndNothingPersisted(
            @ForAll @NotBlank @StringLength(min = 1, max = 50) String invalidTriggerType) throws Exception {

        Assume.that(!VALID_TRIGGER_TYPES.contains(invalidTriggerType.toUpperCase()));
        Assume.that(!invalidTriggerType.trim().isEmpty());

        String wabaId = "waba-val-trig-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Trigger Validation Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        long countBefore = workflowRepository.count();

        // Send raw JSON with an invalid triggerType string — Spring's enum deserialization
        // will reject it with a 400 before the service layer is reached
        String rawBody = String.format(
                "{\"wabaId\":\"%s\",\"name\":\"Test\",\"triggerType\":\"%s\","
                        + "\"triggerConfig\":{},\"actions\":[{\"type\":\"SEND_TEXT_MESSAGE\",\"text\":\"Hi\"}]}",
                wabaId, invalidTriggerType);

        String adminToken = jwtTokenProvider.generateToken("admin", List.of("ADMIN"), null);

        mockMvc.perform(post("/api/v1/workflows")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(rawBody))
                .andExpect(status().isBadRequest());

        assertThat(workflowRepository.count())
                .as("No workflow row must be persisted for invalid trigger type")
                .isEqualTo(countBefore);

        customerRepository.delete(customer);
    }

    // Property 5c: Invalid action type at service layer throws and no row is persisted
    @Property(tries = 100)
    void invalidActionTypeAtServiceLayerThrowsAndNothingPersisted(
            @ForAll @NotBlank @StringLength(min = 1, max = 50) String invalidActionType) {

        Assume.that(!VALID_ACTION_TYPES.contains(invalidActionType.toUpperCase()));

        String wabaId = "waba-svc-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Service Validation Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        long countBefore = workflowRepository.count();

        WorkflowRequest request = new WorkflowRequest();
        request.setWabaId(wabaId);
        request.setName("Test Workflow");
        request.setTriggerType(TriggerType.MESSAGE_RECEIVED);
        request.setTriggerConfig(Map.of());
        request.setActions(List.of(Map.of("type", invalidActionType)));

        assertThatThrownBy(() -> workflowService.createWorkflow(request))
                .as("Invalid action type must throw IllegalArgumentException")
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining(invalidActionType);

        assertThat(workflowRepository.count())
                .as("No workflow row must be persisted after service-layer rejection")
                .isEqualTo(countBefore);

        customerRepository.delete(customer);
    }

    // Property 5d: Valid trigger types and action types are always accepted
    @Property(tries = 30)
    void validTriggerAndActionTypesAreAlwaysAccepted(
            @ForAll("validTriggerTypes") TriggerType triggerType,
            @ForAll("validActionTypes") String actionType) {

        String wabaId = "waba-ok-" + System.nanoTime();
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Valid Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        WorkflowRequest request = new WorkflowRequest();
        request.setWabaId(wabaId);
        request.setName("Valid Workflow");
        request.setTriggerType(triggerType);
        request.setTriggerConfig(triggerType == TriggerType.KEYWORD_MATCH
                ? Map.of("keyword", "HELP") : Map.of());
        request.setActions(List.of(Map.of("type", actionType, "text", "Hello")));

        var response = workflowService.createWorkflow(request);
        assertThat(response.getId()).isNotNull();
        assertThat(response.getWabaId()).isEqualTo(wabaId);

        workflowRepository.deleteById(response.getId());
        customerRepository.delete(customer);
    }

    @Provide
    Arbitrary<TriggerType> validTriggerTypes() {
        return Arbitraries.of(TriggerType.values());
    }

    @Provide
    Arbitrary<String> validActionTypes() {
        return Arbitraries.of("SEND_TEXT_MESSAGE", "SEND_TEMPLATE_MESSAGE", "WEBHOOK_FORWARD");
    }
}
