package com.smartx.metaprovider.pbt;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.webhook.WebhookHandlerService;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 4: Webhook Event Routing Correctness
 * Validates: Requirements 10.3, 10.4
 *
 * For any valid webhook payload:
 * - event type "messages" → routing destination must be FLOW_ENGINE
 * - event type "message_status" or "account_update" → routing destination must be LOGGING
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class WebhookRoutingTest {

    @Autowired
    private WebhookHandlerService webhookHandlerService;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @MockBean
    private FlowEngine flowEngine; // prevent actual flow execution

    private final ObjectMapper objectMapper = new ObjectMapper();

    // Property 4a: Payloads with "messages" field route to FLOW_ENGINE
    @Property(tries = 50)
    void messagesEventRoutesToFlowEngine(
            @ForAll @NotBlank @StringLength(min = 3, max = 30) String wabaId,
            @ForAll @NotBlank @StringLength(min = 3, max = 30) String messageText) throws Exception {

        Map<String, Object> payload = buildPayload(wabaId, "messages", messageText);
        byte[] rawBody = objectMapper.writeValueAsBytes(payload);

        WebhookEvent event = webhookHandlerService.persistAndAcknowledge(rawBody);
        webhookHandlerService.processAsync(event);

        // Allow async processing
        Thread.sleep(200);

        WebhookEvent persisted = webhookEventRepository.findById(event.getId()).orElseThrow();
        assertThat(persisted.getRoutingDestination())
                .as("messages event must route to FLOW_ENGINE")
                .isEqualTo("FLOW_ENGINE");

        webhookEventRepository.delete(persisted);
    }

    // Property 4b: Payloads with "statuses" field route to LOGGING
    @Property(tries = 50)
    void statusEventRoutesToLogging(
            @ForAll @NotBlank @StringLength(min = 3, max = 30) String wabaId) throws Exception {

        Map<String, Object> payload = buildPayload(wabaId, "statuses", null);
        byte[] rawBody = objectMapper.writeValueAsBytes(payload);

        WebhookEvent event = webhookHandlerService.persistAndAcknowledge(rawBody);
        webhookHandlerService.processAsync(event);

        Thread.sleep(200);

        WebhookEvent persisted = webhookEventRepository.findById(event.getId()).orElseThrow();
        assertThat(persisted.getRoutingDestination())
                .as("statuses event must route to LOGGING")
                .isEqualTo("LOGGING");
        assertThat(persisted.getProcessingStatus())
                .isEqualTo(WebhookProcessingStatus.PROCESSED);

        webhookEventRepository.delete(persisted);
    }

    private Map<String, Object> buildPayload(String wabaId, String fieldType, String messageText) {
        Object fieldValue;
        if ("messages".equals(fieldType)) {
            fieldValue = List.of(Map.of(
                    "from", "1234567890",
                    "text", Map.of("body", messageText != null ? messageText : "hello")
            ));
        } else {
            fieldValue = List.of(Map.of("id", "msg-id", "status", "delivered"));
        }

        return Map.of(
                "object", "whatsapp_business_account",
                "entry", List.of(Map.of(
                        "id", wabaId,
                        "changes", List.of(Map.of(
                                "field", "messages",
                                "value", Map.of(
                                        "messaging_product", "whatsapp",
                                        "metadata", Map.of(
                                                "phone_number_id", "phone-123",
                                                "display_phone_number", "+1234567890"
                                        ),
                                        fieldType, fieldValue
                                )
                        ))
                ))
        );
    }
}
