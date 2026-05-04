package com.smartx.metaprovider.webhook;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.webhook.exception.SignatureValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
@RequiredArgsConstructor
public class HmacSignatureValidator {

    private final AppProperties appProperties;

    public void validate(byte[] rawBody, String signatureHeader) {
        if (signatureHeader == null || !signatureHeader.startsWith("sha256=")) {
            throw new SignatureValidationException("Missing or malformed X-Hub-Signature-256 header");
        }
        String expected = signatureHeader.substring(7);
        String computed = computeHmac(rawBody);
        if (!MessageDigest.isEqual(computed.getBytes(StandardCharsets.UTF_8),
                                   expected.getBytes(StandardCharsets.UTF_8))) {
            throw new SignatureValidationException("Webhook signature validation failed");
        }
    }

    private String computeHmac(byte[] data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec keySpec = new SecretKeySpec(
                    appProperties.getMeta().getAppSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(keySpec);
            byte[] hash = mac.doFinal(data);
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("HMAC computation failed", e);
        }
    }
}
