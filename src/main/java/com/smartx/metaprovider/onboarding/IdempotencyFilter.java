package com.smartx.metaprovider.onboarding;

import com.smartx.metaprovider.domain.IdempotencyRecord;
import com.smartx.metaprovider.repository.IdempotencyRecordRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

import java.io.IOException;
import java.time.Instant;

/**
 * Servlet filter that enforces idempotency for POST /api/v1/onboarding/** endpoints.
 *
 * On first request with an Idempotency-Key:
 *   - Wraps the response to capture the body
 *   - Proceeds through the filter chain
 *   - Persists IdempotencyRecord(key, responseBody, expiresAt = now+24h)
 *
 * On duplicate request with the same key (within 24 hours):
 *   - Returns the cached response body directly, skipping the filter chain
 *
 * Requirements: 18.2, 18.3
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class IdempotencyFilter extends OncePerRequestFilter {

    private final IdempotencyRecordRepository idempotencyRecordRepository;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return true;
        String uri = request.getRequestURI();
        // Apply to onboarding (legacy) and the public v2 send endpoints (used by external systems).
        return !(uri.startsWith("/api/v1/onboarding/") || uri.startsWith("/api/v2/messages/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String idempotencyKey = request.getHeader("Idempotency-Key");

        if (!StringUtils.hasText(idempotencyKey)) {
            // No key — pass through normally
            filterChain.doFilter(request, response);
            return;
        }

        // Check for existing record
        var existing = idempotencyRecordRepository
                .findByIdempotencyKeyAndExpiresAtAfter(idempotencyKey, Instant.now());

        if (existing.isPresent()) {
            log.info("[IDEMPOTENCY] Cache hit for key={}, returning cached response", idempotencyKey);
            IdempotencyRecord record = existing.get();
            response.setStatus(HttpServletResponse.SC_CREATED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.getWriter().write(record.getResponseBody());
            response.getWriter().flush();
            return;
        }

        // Wrap response to capture body
        ContentCachingResponseWrapper responseWrapper = new ContentCachingResponseWrapper(response);
        filterChain.doFilter(request, responseWrapper);

        // Capture and persist the response body
        byte[] responseBody = responseWrapper.getContentAsByteArray();
        String responseBodyStr = new String(responseBody);

        if (responseWrapper.getStatus() >= 200 && responseWrapper.getStatus() < 300
                && StringUtils.hasText(responseBodyStr)) {
            idempotencyRecordRepository.save(IdempotencyRecord.builder()
                    .idempotencyKey(idempotencyKey)
                    .responseBody(responseBodyStr)
                    .expiresAt(Instant.now().plusSeconds(86400)) // 24 hours
                    .build());
            log.info("[IDEMPOTENCY] Stored response for key={}", idempotencyKey);
        }

        // Copy the captured response back to the actual response
        responseWrapper.copyBodyToResponse();
    }
}
