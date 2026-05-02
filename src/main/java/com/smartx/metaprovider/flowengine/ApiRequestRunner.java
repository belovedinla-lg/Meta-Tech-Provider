package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.Map;

/**
 * Runs a single outbound HTTP request and returns a structured result. Shared
 * between the flow-engine action executor and the flow-builder "Test" button.
 *
 * Inputs are pre-substituted strings (no {{var}} resolution happens here);
 * callers handle interpolation as needed.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ApiRequestRunner {

    private final ObjectMapper objectMapper;
    private final RestTemplate restTemplate = new RestTemplate();

    public record Result(int statusCode, Object response, String error, long durationMs) {}

    public Result run(String method, String url, String headersJson, String body) {
        long start = System.currentTimeMillis();
        if (url == null || url.isBlank()) {
            return new Result(-1, null, "url is required", 0);
        }
        String httpMethod = (method == null ? "GET" : method).toUpperCase();

        HttpHeaders headers = new HttpHeaders();
        if (headersJson != null && !headersJson.isBlank()) {
            try {
                Map<String, Object> parsed = objectMapper.readValue(headersJson,
                        new com.fasterxml.jackson.core.type.TypeReference<>() {});
                parsed.forEach((k, v) -> headers.add(k, String.valueOf(v)));
            } catch (Exception e) {
                return new Result(-1, null, "Invalid headers JSON: " + e.getMessage(),
                        System.currentTimeMillis() - start);
            }
        }
        if (body != null && !body.isBlank() && headers.getContentType() == null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }

        try {
            ResponseEntity<String> resp = restTemplate.exchange(
                    url, HttpMethod.valueOf(httpMethod),
                    new HttpEntity<>(body, headers), String.class);
            return new Result(
                    resp.getStatusCode().value(),
                    parseJsonOrRaw(resp.getBody()),
                    null,
                    System.currentTimeMillis() - start);
        } catch (HttpStatusCodeException e) {
            return new Result(
                    e.getStatusCode().value(),
                    parseJsonOrRaw(e.getResponseBodyAsString()),
                    "HTTP " + e.getStatusCode().value(),
                    System.currentTimeMillis() - start);
        } catch (Exception e) {
            log.warn("[API_REQUEST] {} {} failed: {}", httpMethod, url, e.getMessage());
            return new Result(-1, null, e.getMessage(), System.currentTimeMillis() - start);
        }
    }

    /**
     * Captured-variable shape used by the flow engine (mirrors what ActionExecutor
     * was previously stuffing into capturedVars on success/failure).
     */
    public Object toCapturedValue(Result r) {
        if (r.error() == null) return r.response();
        Map<String, Object> err = new HashMap<>();
        err.put("error", true);
        if (r.statusCode() >= 0) err.put("status", r.statusCode());
        err.put("message", r.error());
        if (r.response() != null) err.put("body", r.response());
        return err;
    }

    private Object parseJsonOrRaw(String body) {
        if (body == null) return null;
        try { return objectMapper.readValue(body, Object.class); }
        catch (Exception e) { return body; }
    }
}
