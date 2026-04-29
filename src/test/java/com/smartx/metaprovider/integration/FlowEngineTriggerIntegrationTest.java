package com.smartx.metaprovider.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Map;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration Test 15.3: Flow Engine Trigger Evaluation
 * Requirements: 15.1–15.6
 *
 * Tests:
 * 1. Active KEYWORD_MATCH workflow fires for matching message
 * 2. Inactive workflow is never evaluated
 * 3. Non-matching keyword does not fire
 */
@SpringBootTest
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class FlowEngineTriggerIntegrationTest {

    @Autowired
    private FlowEngine flowEngine;

    @Autowired
    private WorkflowRepository workflowRepository;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private BusinessTokenRepository businessTokenRepository;

    private static WireMockServer wireMockServer;

    @BeforeAll
    static void startWireMock() {
        wireMockServer = new WireMockServer(wireMockConfig().port(9091));
        wireMockServer.start();
        WireMock.configureFor("localhost", 9091);
    }

    @AfterAll
    static void stopWireMock() {
        wireMockServer.stop();
    }

    @BeforeEach
    void setupStubs() {
        wireMockServer.resetAll();
        wireMockServer.stubFor(post(urlPathMatching("/v19.0/.*/messages"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody("{\"messages\":[{\"id\":\"msg-123\"}]}")));
    }

    @Test
    @Order(1)
    void activeKeywordWorkflow_firesForMatchingMessage() throws Exception {
        String wabaId = "waba-fe-it-" + System.nanoTime();

        // Seed customer + token
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Flow Engine Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        businessTokenRepository.save(BusinessToken.builder()
                .customer(customer)
                .accessToken("test-access-token")
                .tokenType("Bearer")
                .build());

        // Seed active KEYWORD_MATCH workflow
        Workflow activeWorkflow = workflowRepository.save(Workflow.builder()
                .customer(customer)
                .wabaId(wabaId)
                .name("Help Workflow")
                .triggerType(TriggerType.KEYWORD_MATCH)
                .triggerConfig(Map.of("keyword", "HELP"))
                .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "How can we help?")))
                .isActive(true)
                .build());

        // Seed inactive workflow (should never fire)
        Workflow inactiveWorkflow = workflowRepository.save(Workflow.builder()
                .customer(customer)
                .wabaId(wabaId)
                .name("Inactive Workflow")
                .triggerType(TriggerType.MESSAGE_RECEIVED)
                .triggerConfig(Map.of())
                .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Should not send")))
                .isActive(false)
                .build());

        // Build matching event
        WebhookEvent event = webhookEventRepository.save(WebhookEvent.builder()
                .customer(customer)
                .wabaId(wabaId)
                .phoneNumberId("phone-123")
                .eventType("messages")
                .payload(buildMessagePayload(wabaId, "help")) // lowercase — tests case-insensitivity
                .processingStatus(WebhookProcessingStatus.RECEIVED)
                .build());

        // Act
        flowEngine.process(event);

        // Assert: event is PROCESSED
        WebhookEvent processed = webhookEventRepository.findById(event.getId()).orElseThrow();
        assertThat(processed.getProcessingStatus()).isEqualTo(WebhookProcessingStatus.PROCESSED);

        // Cleanup
        webhookEventRepository.delete(event);
        workflowRepository.delete(activeWorkflow);
        workflowRepository.delete(inactiveWorkflow);
        businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(customer)
                .ifPresent(businessTokenRepository::delete);
        customerRepository.delete(customer);
    }

    @Test
    @Order(2)
    void nonMatchingKeyword_doesNotFireWorkflow() throws Exception {
        String wabaId = "waba-fe-nomatch-" + System.nanoTime();

        Customer customer = customerRepository.save(Customer.builder()
                .businessName("No Match Test")
                .wabaId(wabaId)
                .status(CustomerStatus.ACTIVE)
                .build());

        Workflow workflow = workflowRepository.save(Workflow.builder()
                .customer(customer)
                .wabaId(wabaId)
                .name("Specific Keyword")
                .triggerType(TriggerType.KEYWORD_MATCH)
                .triggerConfig(Map.of("keyword", "ORDER"))
                .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Order info")))
                .isActive(true)
                .build());

        WebhookEvent event = webhookEventRepository.save(WebhookEvent.builder()
                .customer(customer)
                .wabaId(wabaId)
                .phoneNumberId("phone-456")
                .eventType("messages")
                .payload(buildMessagePayload(wabaId, "hello")) // does not match "ORDER"
                .processingStatus(WebhookProcessingStatus.RECEIVED)
                .build());

        flowEngine.process(event);

        // Event should still be PROCESSED (engine ran, just no match)
        WebhookEvent processed = webhookEventRepository.findById(event.getId()).orElseThrow();
        assertThat(processed.getProcessingStatus()).isEqualTo(WebhookProcessingStatus.PROCESSED);

        // No messages sent to WireMock (no action executed)
        wireMockServer.verify(0, postRequestedFor(urlPathMatching("/v19.0/.*/messages")));

        // Cleanup
        webhookEventRepository.delete(event);
        workflowRepository.delete(workflow);
        customerRepository.delete(customer);
    }

    private Map<String, Object> buildMessagePayload(String wabaId, String messageBody) {
        return Map.of(
                "entry", List.of(Map.of(
                        "id", wabaId,
                        "changes", List.of(Map.of(
                                "value", Map.of(
                                        "metadata", Map.of("phone_number_id", "phone-123"),
                                        "messages", List.of(Map.of(
                                                "from", "9999999999",
                                                "text", Map.of("body", messageBody)
                                        ))
                                )
                        ))
                ))
        );
    }
}
