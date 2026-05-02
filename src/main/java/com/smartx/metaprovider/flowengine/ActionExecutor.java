package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.inbox.InboxEventPublisher;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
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
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final InboxEventPublisher inboxEventPublisher;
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
                        MessageResponse resp = metaApiClient.sendTextMessage(event.getPhoneNumberId(), senderPhone, text, accessToken);
                        persistBotText(event, senderPhone, text, resp);
                    }
                    case "SEND_TEMPLATE_MESSAGE" -> {
                        TemplateConfig template = new TemplateConfig();
                        template.setTemplateName((String) action.get("templateName"));
                        template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                        MessageResponse resp = metaApiClient.sendTemplateMessage(event.getPhoneNumberId(), senderPhone, template, accessToken);
                        persistBotTemplate(event, senderPhone, template, resp);
                    }
                    case "WEBHOOK_FORWARD" -> log.info("[FLOW_ENGINE] WEBHOOK_FORWARD action not yet implemented");

                    // Frontend-format action types (saved by NodeConfigPanel).
                    case "textMessage" -> {
                        String text = (String) action.get("messageContent");
                        MessageResponse resp = metaApiClient.sendTextMessage(event.getPhoneNumberId(), senderPhone, text, accessToken);
                        persistBotText(event, senderPhone, text, resp);
                    }
                    case "templateMessage" -> {
                        TemplateConfig template = new TemplateConfig();
                        template.setTemplateName((String) action.get("templateName"));
                        template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                        MessageResponse resp = metaApiClient.sendTemplateMessage(event.getPhoneNumberId(), senderPhone, template, accessToken);
                        persistBotTemplate(event, senderPhone, template, resp);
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

    private void persistBotText(WebhookEvent event, String contactPhone, String text, MessageResponse resp) {
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", "text",
                "text", Map.of("body", text));
        persistBotMessage(event, contactPhone, MessageType.TEXT, content, text, resp);
    }

    private void persistBotTemplate(WebhookEvent event, String contactPhone, TemplateConfig template, MessageResponse resp) {
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", "template",
                "template", Map.of(
                        "name", template.getTemplateName(),
                        "language", Map.of("code", template.getLanguageCode())));
        persistBotMessage(event, contactPhone, MessageType.TEMPLATE,
                content, "[template:" + template.getTemplateName() + "]", resp);
    }

    private void persistBotMessage(WebhookEvent event, String contactPhone, MessageType type,
                                   Map<String, Object> content, String textBody, MessageResponse resp) {
        try {
            String wabaId = event.getWabaId();
            if (wabaId == null) return;
            conversationRepository.findByWabaIdAndContactPhone(wabaId, contactPhone)
                    .ifPresent(conv -> {
                        Instant now = Instant.now();
                        Message msg = Message.builder()
                                .conversation(conv)
                                .direction(MessageDirection.BOT_OUTBOUND)
                                .type(type)
                                .content(content)
                                .textBody(textBody)
                                .waMessageId(resp == null ? null : resp.getMessageId())
                                .status(MessageStatus.SENT)
                                .build();
                        msg.setCreatedAt(now);
                        messageRepository.save(msg);
                        conv.setLastMessageAt(now);
                        conversationRepository.save(conv);
                        inboxEventPublisher.publishMessage(conv, msg);
                    });
        } catch (Exception e) {
            // Persistence is best-effort: the customer already received the WhatsApp message.
            log.warn("[FLOW_ENGINE] Failed to persist BOT_OUTBOUND message: {}", e.getMessage());
        }
    }
}
