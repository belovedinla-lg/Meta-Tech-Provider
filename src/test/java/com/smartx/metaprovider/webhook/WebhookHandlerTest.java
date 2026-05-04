package com.smartx.metaprovider.webhook;

// Feature: meta-whatsapp-tech-provider, Property 3: Webhook Signature Rejection

import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import net.jqwik.api.*;
import net.jqwik.api.constraints.AlphaChars;
import net.jqwik.api.constraints.StringLength;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 3: Webhook Signature Rejection
 * Validates: Requirements 9.3
 *
 * For any incoming POST to /api/v1/webhooks/meta where the X-Hub-Signature-256
 * header is absent, malformed, or computed from a different secret, the system
 * must return HTTP 403 and must not persist or process the payload.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WebhookHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @MockBean
    private FlowEngine flowEngine; // prevent actual async flow execution

    private static final String WRONG_SECRET = "wrong-secret-not-configured";

    /**
     * Property 3a: Missing X-Hub-Signature-256 header → HTTP 403, zero rows persisted.
     * Validates: Requirements 9.3
     */
    @Property(tries = 100)
    void missingSignatureHeader_returns403AndNothingPersisted(
            @ForAll @AlphaChars @StringLength(min = 1, max = 200) String payloadContent) throws Exception {

        webhookEventRepository.deleteAll();
        byte[] body = ("{\"data\":\"" + payloadContent + "\"}").getBytes(StandardCharsets.UTF_8);

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        assertThat(webhookEventRepository.count())
                .as("No WebhookEvent must be persisted when signature header is missing")
                .isEqualTo(0L);
    }

    /**
     * Property 3b: Tampered signature (valid format but computed with wrong secret) → HTTP 403, zero rows persisted.
     * Validates: Requirements 9.3
     */
    @Property(tries = 100)
    void tamperedSignature_returns403AndNothingPersisted(
            @ForAll @AlphaChars @StringLength(min = 1, max = 200) String payloadContent) throws Exception {

        webhookEventRepository.deleteAll();
        byte[] body = ("{\"data\":\"" + payloadContent + "\"}").getBytes(StandardCharsets.UTF_8);
        // Compute HMAC with a DIFFERENT secret than the configured "test-app-secret"
        String tamperedSignature = "sha256=" + computeHmac(body, WRONG_SECRET);

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", tamperedSignature)
                        .content(body))
                .andExpect(status().isForbidden());

        assertThat(webhookEventRepository.count())
                .as("No WebhookEvent must be persisted when signature is computed with wrong secret")
                .isEqualTo(0L);
    }

    /**
     * Property 3c: Malformed signature (random string not matching sha256=<hex>) → HTTP 403, zero rows persisted.
     * Validates: Requirements 9.3
     */
    @Property(tries = 100)
    void malformedSignatureHeader_returns403AndNothingPersisted(
            @ForAll @AlphaChars @StringLength(min = 1, max = 200) String payloadContent,
            @ForAll @AlphaChars @StringLength(min = 1, max = 80) String randomHeader) throws Exception {

        webhookEventRepository.deleteAll();
        byte[] body = ("{\"data\":\"" + payloadContent + "\"}").getBytes(StandardCharsets.UTF_8);
        // Ensure the header does NOT start with "sha256=" so it is always malformed
        String malformedHeader = "bad=" + randomHeader;

        mockMvc.perform(post("/api/v1/webhooks/meta")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Hub-Signature-256", malformedHeader)
                        .content(body))
                .andExpect(status().isForbidden());

        assertThat(webhookEventRepository.count())
                .as("No WebhookEvent must be persisted when signature header is malformed")
                .isEqualTo(0L);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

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
