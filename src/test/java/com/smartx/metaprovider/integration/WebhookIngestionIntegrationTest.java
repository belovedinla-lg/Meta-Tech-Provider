package com.smartx.metaprovider.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration Test 15.2: Webhook Ingestion End-to-End
 * Requirements: 9.2–9.4, 10.1–10.5
 *
 * Tests:
 * 1. Valid signed payload → WebhookEvent persisted with RECEIVED status
 * 2. Unsigned payload → 403, no DB row
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WebhookIngestionIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @MockBean
    private FlowEngine flowEngine; // prevent actual flow execution

    private static final String TEST_APP_SECRET = "test-app-secret";

    @Test
    void validSignedPayload_isPersisted() throws Exception {
        Map<String, Object> payload = buildMessagesPayload("waba-wh-it-123");
        byte[] body = objectMapper.writeValueAsBytes(payload);
        String signature = "sha256=" + computeHmac(body, TEST_APP_SECRET);

        long countBefore = webhookEventRepository.count();

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", signature)
                        .content(body))
                .andExpect(status().isOk());

        // Allow async processing
        Thread.sleep(300);

        long countAfter = webhookEventRepository.count();
        assertThat(countAfter).isGreaterThan(countBefore);

        // Find the persisted event
        var events = webhookEventRepository.findAll();
        var event = events.stream()
                .filter(e -> "waba-wh-it-123".equals(e.getWabaId()))
                .findFirst();
        assertThat(event).isPresent();
        assertThat(event.get().getProcessingStatus())
                .isIn(WebhookProcessingStatus.RECEIVED,
                      WebhookProcessingStatus.PROCESSED,
                      WebhookProcessingStatus.FAILED);

        // Cleanup
        event.ifPresent(webhookEventRepository::delete);
    }

    @Test
    void missingSignature_returns403AndNothingPersisted() throws Exception {
        Map<String, Object> payload = buildMessagesPayload("waba-unsigned-999");
        byte[] body = objectMapper.writeValueAsBytes(payload);

        long countBefore = webhookEventRepository.count();

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        long countAfter = webhookEventRepository.count();
        assertThat(countAfter)
                .as("No WebhookEvent row must be persisted for unsigned request")
                .isEqualTo(countBefore);
    }

    @Test
    void tamperedSignature_returns403AndNothingPersisted() throws Exception {
        Map<String, Object> payload = buildMessagesPayload("waba-tampered-888");
        byte[] body = objectMapper.writeValueAsBytes(payload);

        // Compute signature for different content
        String wrongSignature = "sha256=" + computeHmac("different-content".getBytes(), TEST_APP_SECRET);

        long countBefore = webhookEventRepository.count();

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", wrongSignature)
                        .content(body))
                .andExpect(status().isForbidden());

        long countAfter = webhookEventRepository.count();
        assertThat(countAfter)
                .as("No WebhookEvent row must be persisted for tampered signature")
                .isEqualTo(countBefore);
    }

    private Map<String, Object> buildMessagesPayload(String wabaId) {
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
                                        "messages", List.of(Map.of(
                                                "from", "9999999999",
                                                "text", Map.of("body", "hello")
                                        ))
                                )
                        ))
                ))
        );
    }

    private String computeHmac(byte[] data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(data);
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
