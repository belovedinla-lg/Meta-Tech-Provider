package com.smartx.metaprovider.flowengine;

import com.smartx.metaprovider.domain.Workflow;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class TriggerEvaluator {

    private final ObjectMapper objectMapper;

    public boolean evaluate(Workflow workflow, WebhookEvent event) {
        return switch (workflow.getTriggerType()) {
            case KEYWORD_MATCH -> evaluateKeywordMatch(workflow, event);
            case MESSAGE_RECEIVED -> "messages".equals(event.getEventType());
            case ACCOUNT_STATUS_CHANGE -> "account_update".equals(event.getEventType());
        };
    }

    private boolean evaluateKeywordMatch(Workflow workflow, WebhookEvent event) {
        String keyword = (String) workflow.getTriggerConfig().get("keyword");
        if (keyword == null) return false;

        String messageBody = extractMessageBody(event);
        if (messageBody == null) return false;

        return keyword.trim().equalsIgnoreCase(messageBody.trim());
    }

    private String extractMessageBody(WebhookEvent event) {
        try {
            JsonNode node = objectMapper.valueToTree(event.getPayload());
            return node.path("entry").path(0)
                    .path("changes").path(0)
                    .path("value").path("messages").path(0)
                    .path("text").path("body").asText(null);
        } catch (Exception e) {
            log.warn("Cannot extract message body from webhook event id={}", event.getId());
            return null;
        }
    }
}
