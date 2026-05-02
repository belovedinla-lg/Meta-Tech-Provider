package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class ActionExecutor {

    private static final int MAX_RETRIES = 3;
    private static final long[] BACKOFF_MS = {1000L, 2000L, 4000L};

    private final MetaApiClient metaApiClient;
    private final BusinessTokenRepository businessTokenRepository;
    private final CustomerRepository customerRepository;
    private final ObjectMapper objectMapper;

    public void execute(UUID workflowId, List<Map<String, Object>> actions, WebhookEvent event) {
        String senderPhone = extractSenderPhone(event);
        String accessToken = resolveAccessToken(event);

        for (Map<String, Object> action : actions) {
            String type = (String) action.get("type");
            executeWithRetry(workflowId, type, () -> {
                switch (type) {
                    // Backend-format action types (legacy / programmatic).
                    case "SEND_TEXT_MESSAGE" -> {
                        String text = (String) action.get("text");
                        metaApiClient.sendTextMessage(event.getPhoneNumberId(), senderPhone, text, accessToken);
                    }
                    case "SEND_TEMPLATE_MESSAGE" -> {
                        TemplateConfig template = new TemplateConfig();
                        template.setTemplateName((String) action.get("templateName"));
                        template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                        metaApiClient.sendTemplateMessage(event.getPhoneNumberId(), senderPhone, template, accessToken);
                    }
                    case "WEBHOOK_FORWARD" -> log.info("[FLOW_ENGINE] WEBHOOK_FORWARD action not yet implemented");

                    // Frontend-format action types (saved by NodeConfigPanel).
                    case "textMessage" -> {
                        String text = (String) action.get("messageContent");
                        metaApiClient.sendTextMessage(event.getPhoneNumberId(), senderPhone, text, accessToken);
                    }
                    case "templateMessage" -> {
                        TemplateConfig template = new TemplateConfig();
                        template.setTemplateName((String) action.get("templateName"));
                        template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                        metaApiClient.sendTemplateMessage(event.getPhoneNumberId(), senderPhone, template, accessToken);
                    }

                    default -> {
                        log.warn("[FLOW_ENGINE] Unknown action type: {}", type);
                        throw new IllegalStateException("Unsupported action type: " + type);
                    }
                }
            });
        }
    }

    private void executeWithRetry(UUID workflowId, String actionType, Runnable action) {
        Exception lastException = null;
        for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            try {
                action.run();
                log.info("[FLOW_ENGINE] workflowId={} actionType={} outcome=SUCCESS attempt={}", workflowId, actionType, attempt);
                return;
            } catch (Exception e) {
                lastException = e;
                log.warn("[FLOW_ENGINE] workflowId={} actionType={} outcome=FAILED attempt={} error={}",
                        workflowId, actionType, attempt, e.getMessage());
                if (attempt < MAX_RETRIES) {
                    try { Thread.sleep(BACKOFF_MS[attempt]); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
        }
        log.error("[FLOW_ENGINE] workflowId={} actionType={} EXHAUSTED retries error={}",
                workflowId, actionType, lastException != null ? lastException.getMessage() : "unknown");
    }

    private String extractSenderPhone(WebhookEvent event) {
        try {
            JsonNode node = objectMapper.valueToTree(event.getPayload());
            return node.path("entry").path(0)
                    .path("changes").path(0)
                    .path("value").path("messages").path(0)
                    .path("from").asText(null);
        } catch (Exception e) {
            return null;
        }
    }

    private String resolveAccessToken(WebhookEvent event) {
        if (event.getCustomer() == null) return null;
        return businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(event.getCustomer())
                .map(t -> t.getAccessToken())
                .orElse(null);
    }
}
