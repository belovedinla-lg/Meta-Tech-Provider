package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.webhook.HmacSignatureValidator;
import com.smartx.metaprovider.webhook.exception.SignatureValidationException;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatNoException;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 3: Webhook Signature Rejection
 * Validates: Requirements 9.3
 *
 * For any POST to /api/v1/webhooks/meta where X-Hub-Signature-256 is absent,
 * malformed, or computed from a different secret, the system must reject with
 * SignatureValidationException and must not process the payload.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class WebhookSignatureTest {

    @Autowired
    private HmacSignatureValidator signatureValidator;

    // Property 3a: Missing signature header always rejected
    @Property(tries = 100)
    void missingSignatureHeaderIsAlwaysRejected(
            @ForAll @NotBlank @StringLength(min = 1, max = 500) String payload) {

        byte[] body = payload.getBytes(StandardCharsets.UTF_8);

        assertThatThrownBy(() -> signatureValidator.validate(body, null))
                .as("Null signature header must throw SignatureValidationException")
                .isInstanceOf(SignatureValidationException.class);
    }

    // Property 3b: Malformed signature header (no sha256= prefix) always rejected
    @Property(tries = 100)
    void malformedSignatureHeaderIsAlwaysRejected(
            @ForAll @NotBlank @StringLength(min = 1, max = 200) String payload,
            @ForAll @NotBlank @StringLength(min = 1, max = 100) String randomHeader) {

        // Ensure it doesn't accidentally start with "sha256="
        String badHeader = randomHeader.replace("sha256=", "invalid=");
        final String finalBadHeader = badHeader.startsWith("sha256=") ? "bad=" + badHeader : badHeader;

        final byte[] body = payload.getBytes(StandardCharsets.UTF_8);
        final String Header = badHeader;

        assertThatThrownBy(() -> signatureValidator.validate(body, finalBadHeader))
                .as("Malformed signature header must throw SignatureValidationException")
                .isInstanceOf(SignatureValidationException.class);
    }

    // Property 3c: Tampered payload (correct signature for different body) always rejected
    @Property(tries = 100)
    void tamperedPayloadIsAlwaysRejected(
            @ForAll @NotBlank @StringLength(min = 5, max = 200) String originalPayload,
            @ForAll @NotBlank @StringLength(min = 5, max = 200) String tamperedPayload) {

        Assume.that(!originalPayload.equals(tamperedPayload));

        // Compute valid signature for originalPayload using test secret
        String testSecret = "test-app-secret";
        String validSignature = "sha256=" + computeHmac(originalPayload.getBytes(StandardCharsets.UTF_8), testSecret);

        // Validate tampered payload against signature for original — must fail
        byte[] tamperedBody = tamperedPayload.getBytes(StandardCharsets.UTF_8);

        assertThatThrownBy(() -> signatureValidator.validate(tamperedBody, validSignature))
                .as("Tampered payload must fail signature validation")
                .isInstanceOf(SignatureValidationException.class);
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
