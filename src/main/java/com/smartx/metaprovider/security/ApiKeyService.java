package com.smartx.metaprovider.security;

import com.smartx.metaprovider.domain.ApiKey;
import com.smartx.metaprovider.repository.ApiKeyRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Optional;

/**
 * Issues, looks up, and verifies API keys. Tokens are random 32-char base62
 * strings with a "wsk_" prefix; the full token is shown to the caller exactly
 * once at creation, and only its SHA-256 hash is stored.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ApiKeyService {

    private static final String TOKEN_PREFIX = "wsk_";
    private static final int RANDOM_LENGTH = 32;
    private static final int DISPLAY_PREFIX_LENGTH = 12; // "wsk_a1b2c3d4"
    private static final char[] ALPHABET =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".toCharArray();

    private final ApiKeyRepository apiKeyRepository;
    private final SecureRandom random = new SecureRandom();

    /** The full token is only available here — caller must show it to the user once. */
    public record IssuedKey(ApiKey row, String fullToken) {}

    @Transactional
    public IssuedKey issue(com.smartx.metaprovider.domain.Customer customer, String name,
                           com.smartx.metaprovider.domain.AppUser createdBy) {
        String token = TOKEN_PREFIX + randomString(RANDOM_LENGTH);
        String prefix = token.substring(0, DISPLAY_PREFIX_LENGTH);
        String hash = sha256Hex(token);

        ApiKey row = ApiKey.builder()
                .customer(customer)
                .wabaId(customer.getWabaId())
                .name(name)
                .keyPrefix(prefix)
                .keyHash(hash)
                .createdByUser(createdBy)
                .build();
        apiKeyRepository.save(row);
        log.info("[API_KEY] issued id={} prefix={} waba={}", row.getId(), prefix, customer.getWabaId());
        return new IssuedKey(row, token);
    }

    @Transactional
    public void revoke(java.util.UUID id) {
        apiKeyRepository.findById(id).ifPresent(k -> {
            if (k.getRevokedAt() == null) {
                k.setRevokedAt(Instant.now());
                apiKeyRepository.save(k);
                log.info("[API_KEY] revoked id={} prefix={}", k.getId(), k.getKeyPrefix());
            }
        });
    }

    /**
     * Look up an API key by the bearer token a caller sent. Returns empty if the
     * token doesn't match any active key. Bumps last_used_at on success.
     */
    @Transactional
    public Optional<ApiKey> verify(String token) {
        if (token == null || !token.startsWith(TOKEN_PREFIX) || token.length() < DISPLAY_PREFIX_LENGTH) {
            return Optional.empty();
        }
        String prefix = token.substring(0, DISPLAY_PREFIX_LENGTH);
        Optional<ApiKey> opt = apiKeyRepository.findByKeyPrefix(prefix);
        if (opt.isEmpty()) return Optional.empty();
        ApiKey k = opt.get();
        if (k.getRevokedAt() != null) return Optional.empty();
        if (!constantTimeEquals(k.getKeyHash(), sha256Hex(token))) return Optional.empty();

        // Touch lastUsedAt at most once a minute to avoid hot-write churn.
        Instant now = Instant.now();
        if (k.getLastUsedAt() == null || java.time.Duration.between(k.getLastUsedAt(), now).getSeconds() > 60) {
            k.setLastUsedAt(now);
            apiKeyRepository.save(k);
        }
        return Optional.of(k);
    }

    private String randomString(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) sb.append(ALPHABET[random.nextInt(ALPHABET.length)]);
        return sb.toString();
    }

    private static String sha256Hex(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception e) {
            throw new RuntimeException("SHA-256 unavailable", e);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) return false;
        int diff = 0;
        for (int i = 0; i < a.length(); i++) diff |= a.charAt(i) ^ b.charAt(i);
        return diff == 0;
    }
}
