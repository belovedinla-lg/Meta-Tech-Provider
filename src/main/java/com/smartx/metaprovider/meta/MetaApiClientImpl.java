package com.smartx.metaprovider.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.meta.exception.DuplicateRegistrationException;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.meta.exception.TokenExpiredException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
public class MetaApiClientImpl implements MetaApiClient {

    private static final int MAX_RETRIES = 3;
    private static final long[] BACKOFF_MS = {1000L, 2000L, 4000L};

    private final RestTemplate restTemplate;
    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;

    public MetaApiClientImpl(AppProperties appProperties) {
        this.appProperties = appProperties;
        this.restTemplate = new RestTemplate();
        this.objectMapper = new ObjectMapper();
    }

    private String graphUrl(String path) {
        return "https://graph.facebook.com/" + appProperties.getMeta().getGraphApiVersion() + path;
    }

    @Override
    public BusinessTokenDto exchangeToken(String code, String wabaId) {
        String url = graphUrl("/oauth/access_token");
        Map<String, String> body = Map.of(
                "client_id", appProperties.getMeta().getAppId(),
                "client_secret", appProperties.getMeta().getAppSecret(),
                "code", code
        );
        return executeWithRetry("exchangeToken", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, null), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            if (node.has("error")) {
                String errorCode = node.path("error").path("code").asText();
                if ("100".equals(errorCode) || errorCode.contains("expired")) {
                    throw new TokenExpiredException("Token code has expired");
                }
                throw new MetaApiException("Token exchange failed: " + node.path("error").path("message").asText(), response.getStatusCode().value());
            }
            BusinessTokenDto dto = new BusinessTokenDto();
            dto.setAccessToken(node.path("access_token").asText());
            dto.setTokenType(node.path("token_type").asText("Bearer"));
            return dto;
        }, false);
    }

    @Override
    public void registerPhoneNumber(String phoneNumberId, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/register");
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "pin", appProperties.getMeta().getDefaultPhonePin()
        );
        executeWithRetry("registerPhoneNumber", () -> {
            try {
                restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            } catch (HttpClientErrorException e) {
                String responseBody = e.getResponseBodyAsString();
                if (responseBody.contains("already_registered") || responseBody.contains("Duplicate")) {
                    throw new DuplicateRegistrationException("Phone number already registered: " + phoneNumberId);
                }
                throw new MetaApiException("Phone registration failed: " + responseBody, e.getStatusCode().value());
            }
            return null;
        }, true);
    }

    @Override
    public void subscribeWebhook(String wabaId, String accessToken, String webhookUrl, String verifyToken) {
        String url = graphUrl("/" + wabaId + "/subscribed_apps");
        Map<String, Object> body = Map.of(
                "subscribed_fields", List.of("messages", "message_deliveries", "message_reads")
        );
        executeWithRetry("subscribeWebhook", () -> {
            restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            return null;
        }, true);
    }

    @Override
    public MessageResponse sendTextMessage(String phoneNumberId, String to, String text, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "text",
                "text", Map.of("body", text)
        );
        return executeWithRetry("sendTextMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendTemplateMessage(String phoneNumberId, String to, TemplateConfig template, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");
        Map<String, Object> templateBody = new HashMap<>();
        templateBody.put("name", template.getTemplateName());
        templateBody.put("language", Map.of("code", template.getLanguageCode()));
        if (template.getComponents() != null) {
            templateBody.put("components", template.getComponents());
        }
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "template",
                "template", templateBody
        );
        return executeWithRetry("sendTemplateMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendButtonMessage(String phoneNumberId, String to, String text,
                                             java.util.List<String> buttonTitles, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");

        java.util.List<Map<String, Object>> buttons = new java.util.ArrayList<>();
        if (buttonTitles != null) {
            int idx = 0;
            for (String title : buttonTitles) {
                if (title == null || title.isBlank()) continue;
                String trimmed = title.trim();
                if (trimmed.length() > 20) trimmed = trimmed.substring(0, 20); // Meta limit
                buttons.add(Map.of(
                        "type", "reply",
                        "reply", Map.of("id", "btn_" + idx, "title", trimmed)
                ));
                idx++;
                if (idx >= 3) break; // Meta allows max 3 buttons
            }
        }
        if (buttons.isEmpty()) {
            throw new MetaApiException("buttonMessage requires at least one non-blank button title", 400);
        }

        Map<String, Object> interactive = Map.of(
                "type", "button",
                "body", Map.of("text", text == null ? "" : text),
                "action", Map.of("buttons", buttons)
        );
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        return executeWithRetry("sendButtonMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendMediaMessage(String phoneNumberId, String to, String mediaType,
                                            String mediaUrl, String caption, String accessToken) {
        if (mediaUrl == null || mediaUrl.isBlank()) {
            throw new MetaApiException("mediaMessage requires a mediaUrl", 400);
        }
        String type = (mediaType == null || mediaType.isBlank()) ? "image" : mediaType.toLowerCase();
        if (!java.util.Set.of("image", "video", "audio", "document").contains(type)) {
            throw new MetaApiException("Unsupported mediaType: " + mediaType, 400);
        }

        Map<String, Object> media = new HashMap<>();
        media.put("link", mediaUrl);
        // audio doesn't accept caption per Meta spec
        if (caption != null && !caption.isBlank() && !"audio".equals(type)) {
            media.put("caption", caption);
        }
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", type,
                type, media
        );

        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendMediaMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendListMessage(String phoneNumberId, String to, String body,
                                           String buttonLabel, java.util.List<String> rowTitles,
                                           String accessToken) {
        if (rowTitles == null || rowTitles.isEmpty()) {
            throw new MetaApiException("listMessage requires at least one row", 400);
        }

        String trigger = (buttonLabel == null || buttonLabel.isBlank()) ? "Choose" : buttonLabel.trim();
        if (trigger.length() > 20) trigger = trigger.substring(0, 20); // Meta limit

        java.util.List<Map<String, Object>> rows = new java.util.ArrayList<>();
        int idx = 0;
        for (String title : rowTitles) {
            if (title == null || title.isBlank()) continue;
            String t = title.trim();
            if (t.length() > 24) t = t.substring(0, 24); // Meta row title limit
            rows.add(Map.of("id", "row_" + idx, "title", t));
            idx++;
            if (idx >= 10) break; // Meta cap
        }

        Map<String, Object> interactive = Map.of(
                "type", "list",
                "body", Map.of("text", body == null ? "" : body),
                "action", Map.of(
                        "button", trigger,
                        "sections", java.util.List.of(Map.of("rows", rows))
                )
        );
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendListMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendLocationRequest(String phoneNumberId, String to, String prompt, String accessToken) {
        Map<String, Object> interactive = Map.of(
                "type", "location_request_message",
                "body", Map.of("text", prompt == null ? "Please share your location" : prompt),
                "action", Map.of("name", "send_location")
        );
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendLocationRequest", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public String fetchUserEmail(String accessToken) {
        String url = graphUrl("/me?fields=email");
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            ResponseEntity<String> response = restTemplate.exchange(
                    url, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            String email = node.path("email").asText(null);
            log.info("[META_API] operation=fetchUserEmail status={} ", email != null ? "FOUND" : "ABSENT");
            return (email == null || email.isBlank()) ? null : email;
        } catch (Exception e) {
            log.info("[META_API] operation=fetchUserEmail status=SKIPPED reason={}", e.getMessage());
            return null;
        }
    }

    private HttpEntity<String> buildJsonRequest(Object body, String accessToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (accessToken != null) {
            headers.setBearerAuth(accessToken);
        }
        try {
            return new HttpEntity<>(objectMapper.writeValueAsString(body), headers);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot serialize request body", e);
        }
    }

    @FunctionalInterface
    private interface MetaCall<T> {
        T call() throws Exception;
    }

    private <T> T executeWithRetry(String operation, MetaCall<T> call, boolean retryOnError) {
        Exception lastException = null;
        for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            long start = System.currentTimeMillis();
            try {
                T result = call.call();
                long latency = System.currentTimeMillis() - start;
                log.info("[META_API] operation={} attempt={} status=SUCCESS latencyMs={}", operation, attempt, latency);
                return result;
            } catch (TokenExpiredException | DuplicateRegistrationException e) {
                // Non-retryable
                throw (RuntimeException) e;
            } catch (Exception e) {
                long latency = System.currentTimeMillis() - start;
                log.warn("[META_API] operation={} attempt={} status=FAILED latencyMs={} error={}", operation, attempt, latency, e.getMessage());
                lastException = e;
                if (!retryOnError || attempt == MAX_RETRIES) break;
                try {
                    Thread.sleep(BACKOFF_MS[attempt]);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
        if (lastException instanceof RuntimeException re) throw re;
        throw new MetaApiException("Meta API call failed after retries: " + operation, 502);
    }
}
