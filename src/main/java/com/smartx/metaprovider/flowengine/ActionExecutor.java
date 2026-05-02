package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.inbox.InboxEventPublisher;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.MessageRepository;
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

import java.time.Instant;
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
    private final RestTemplate apiRestTemplate = new RestTemplate();

    /**
     * Build a per-step context for a webhook event. The flow engine uses this when
     * starting or resuming a flow run and threads it through each action invocation.
     */
    public FlowRunContext newContext(WebhookEvent event, com.smartx.metaprovider.domain.Conversation conv,
                                     java.util.Map<String, Object> capturedVars) {
        return new FlowRunContext(event, conv, extractSenderPhone(event),
                resolveAccessToken(event), capturedVars, objectMapper);
    }

    /**
     * Execute one action. Returns CONTINUE to advance to the next step, or
     * PAUSE to suspend the run (e.g. askQuestion is awaiting an answer).
     */
    public ActionResult executeSingle(UUID workflowId, Map<String, Object> action, FlowRunContext ctx) {
        String type = (String) action.get("type");
        ActionResult[] result = { ActionResult.CONTINUE };
        executeWithRetry(workflowId, type, () -> {
            switch (type) {
                // Backend-format action types (legacy / programmatic).
                case "SEND_TEXT_MESSAGE" -> {
                    String text = ctx.resolve((String) action.get("text"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), text, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), text, resp);
                }
                case "SEND_TEMPLATE_MESSAGE" -> {
                    TemplateConfig template = new TemplateConfig();
                    template.setTemplateName((String) action.get("templateName"));
                    template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                    MessageResponse resp = metaApiClient.sendTemplateMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), template, ctx.accessToken());
                    persistBotTemplate(ctx.event(), ctx.senderPhone(), template, resp);
                }
                case "WEBHOOK_FORWARD" -> log.info("[FLOW_ENGINE] WEBHOOK_FORWARD action not yet implemented");

                // Frontend-format action types (saved by NodeConfigPanel).
                case "textMessage" -> {
                    String text = ctx.resolve((String) action.get("messageContent"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), text, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), text, resp);
                }
                case "templateMessage" -> {
                    TemplateConfig template = new TemplateConfig();
                    template.setTemplateName((String) action.get("templateName"));
                    template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                    MessageResponse resp = metaApiClient.sendTemplateMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), template, ctx.accessToken());
                    persistBotTemplate(ctx.event(), ctx.senderPhone(), template, resp);
                }
                case "askQuestion" -> {
                    String question = ctx.resolve((String) action.get("questionText"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), question, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), question, resp);
                    result[0] = ActionResult.PAUSE;
                }
                case "apiRequest" -> executeApiRequest(action, ctx);

                default -> {
                    log.warn("[FLOW_ENGINE] Unknown action type: {}", type);
                    throw new IllegalStateException("Unsupported action type: " + type);
                }
            }
        });
        return result[0];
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

    /**
     * Call an external HTTP endpoint and stash the response under the configured
     * variable so subsequent steps can interpolate it via {@code {{var.path}}}.
     * Errors do not abort the run — they are captured into the variable so the flow
     * author can branch on them later.
     */
    private void executeApiRequest(Map<String, Object> action, FlowRunContext ctx) {
        String method = ((String) action.getOrDefault("method", "GET")).toUpperCase();
        String url = ctx.resolve((String) action.get("url"));
        String responseVar = (String) action.get("responseVariable");

        if (url == null || url.isBlank()) {
            log.warn("[FLOW_ENGINE] apiRequest skipped: no url");
            return;
        }

        HttpHeaders headers = new HttpHeaders();
        Object headersConfig = action.get("headers");
        if (headersConfig instanceof String headersStr && !headersStr.isBlank()) {
            try {
                Map<String, Object> parsed = objectMapper.readValue(
                        ctx.resolve(headersStr), new TypeReference<>() {});
                parsed.forEach((k, v) -> headers.add(k, String.valueOf(v)));
            } catch (Exception e) {
                log.warn("[FLOW_ENGINE] apiRequest headers JSON invalid: {}", e.getMessage());
            }
        }

        String body = null;
        Object bodyConfig = action.get("body");
        if (bodyConfig instanceof String bodyStr && !bodyStr.isBlank()) {
            body = ctx.resolve(bodyStr);
            if (headers.getContentType() == null) {
                headers.setContentType(MediaType.APPLICATION_JSON);
            }
        }

        try {
            ResponseEntity<String> response = apiRestTemplate.exchange(
                    url, HttpMethod.valueOf(method), new HttpEntity<>(body, headers), String.class);
            Object parsed = parseJsonOrRaw(response.getBody());
            log.info("[FLOW_ENGINE] apiRequest {} {} → {}", method, url, response.getStatusCode());
            if (responseVar != null && !responseVar.isBlank()) {
                ctx.capturedVars().put(responseVar, parsed);
            }
        } catch (HttpStatusCodeException e) {
            log.warn("[FLOW_ENGINE] apiRequest {} {} → {}", method, url, e.getStatusCode());
            if (responseVar != null && !responseVar.isBlank()) {
                Map<String, Object> err = new java.util.HashMap<>();
                err.put("error", true);
                err.put("status", e.getStatusCode().value());
                err.put("body", parseJsonOrRaw(e.getResponseBodyAsString()));
                ctx.capturedVars().put(responseVar, err);
            }
        } catch (Exception e) {
            log.warn("[FLOW_ENGINE] apiRequest {} {} failed: {}", method, url, e.getMessage());
            if (responseVar != null && !responseVar.isBlank()) {
                Map<String, Object> err = new java.util.HashMap<>();
                err.put("error", true);
                err.put("message", e.getMessage());
                ctx.capturedVars().put(responseVar, err);
            }
        }
    }

    private Object parseJsonOrRaw(String body) {
        if (body == null) return null;
        try {
            return objectMapper.readValue(body, Object.class);
        } catch (Exception e) {
            return body;
        }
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
