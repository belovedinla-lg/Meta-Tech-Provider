package com.smartx.metaprovider.webhook;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.inbox.ConversationService;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class WebhookHandlerService {

    private static final String ROUTING_FLOW_ENGINE = "FLOW_ENGINE";
    private static final String ROUTING_INBOX = "INBOX";
    private static final String ROUTING_LOGGING = "LOGGING";

    private final WebhookEventRepository webhookEventRepository;
    private final CustomerRepository customerRepository;
    private final FlowEngine flowEngine;
    private final ObjectMapper objectMapper;
    private final ConversationService conversationService;
    private final com.smartx.metaprovider.template.TemplateService templateService;

    @Transactional
    public WebhookEvent persistAndAcknowledge(byte[] rawBody) {
        Map<String, Object> payload;
        try {
            payload = objectMapper.readValue(rawBody, new TypeReference<>() {});
        } catch (Exception e) {
            log.warn("Cannot parse webhook payload: {}", new String(rawBody));
            payload = Map.of("raw", new String(rawBody));
        }

        // Extract WABA ID from payload
        String wabaId = extractWabaId(payload);
        String phoneNumberId = extractPhoneNumberId(payload);

        Customer customer = wabaId != null
                ? customerRepository.findByWabaId(wabaId).orElse(null)
                : null;

        WebhookEvent event = WebhookEvent.builder()
                .customer(customer)
                .wabaId(wabaId != null ? wabaId : "unknown")
                .phoneNumberId(phoneNumberId)
                .payload(payload)
                .processingStatus(WebhookProcessingStatus.RECEIVED)
                .build();

        return webhookEventRepository.save(event);
    }

    @Async
    public void processAsync(WebhookEvent event) {
        try {
            String eventType = extractEventType(event.getPayload());
            event.setEventType(eventType);

            if (eventType == null) {
                log.warn("Cannot determine event type for webhook event id={}, payload={}",
                        event.getId(), event.getPayload());
                event.setProcessingStatus(WebhookProcessingStatus.PARSE_FAILED);
                webhookEventRepository.save(event);
                return;
            }

            if ("messages".equals(eventType)) {
                // Persist conversation + message rows for the agent inbox first.
                var ingested = conversationService.ingestInboundMessages(event.getPayload());

                // Only run the bot flow engine if at least one ingested conversation
                // is still bot-handled (no human agent has taken over).
                boolean anyBotHandled = ingested.isEmpty()
                        || ingested.stream().anyMatch(i -> i.conversation().isBotHandling());
                if (anyBotHandled) {
                    event.setRoutingDestination(ROUTING_FLOW_ENGINE);
                    webhookEventRepository.save(event);
                    flowEngine.process(event);
                } else {
                    event.setRoutingDestination(ROUTING_INBOX);
                    event.setProcessingStatus(WebhookProcessingStatus.PROCESSED);
                    event.setProcessedAt(Instant.now());
                    webhookEventRepository.save(event);
                    log.info("[WEBHOOK] eventType=messages wabaId={} routed to INBOX (no bot)", event.getWabaId());
                }
            } else if ("message_template_status_update".equals(eventType)) {
                applyTemplateStatusUpdate(event);
                event.setRoutingDestination(ROUTING_LOGGING);
                event.setProcessingStatus(WebhookProcessingStatus.PROCESSED);
                event.setProcessedAt(Instant.now());
                webhookEventRepository.save(event);
            } else {
                event.setRoutingDestination(ROUTING_LOGGING);
                event.setProcessingStatus(WebhookProcessingStatus.PROCESSED);
                event.setProcessedAt(Instant.now());
                webhookEventRepository.save(event);
                log.info("[WEBHOOK] eventType={} wabaId={} routed to LOGGING", eventType, event.getWabaId());
            }
        } catch (Exception e) {
            log.error("Webhook processing failed for event id={}: {}", event.getId(), e.getMessage());
            event.setProcessingStatus(WebhookProcessingStatus.FAILED);
            webhookEventRepository.save(event);
        }
    }

    /** Pulls the template status fields from the webhook value object and hands off to TemplateService. */
    private void applyTemplateStatusUpdate(WebhookEvent event) {
        try {
            JsonNode value = objectMapper.valueToTree(event.getPayload())
                    .path("entry").path(0)
                    .path("changes").path(0)
                    .path("value");
            String name      = value.path("message_template_name").asText(null);
            String language  = value.path("message_template_language").asText(null);
            String evt       = value.path("event").asText(null);
            String metaId    = value.path("message_template_id").asText(null);
            String reason    = value.path("reason").asText(null);
            templateService.applyStatusUpdate(event.getWabaId(), name, language, evt, metaId, reason);
        } catch (Exception e) {
            log.warn("[WEBHOOK] template status update failed: {}", e.getMessage());
        }
    }

    private String extractWabaId(Map<String, Object> payload) {
        try {
            JsonNode node = objectMapper.valueToTree(payload);
            return node.path("entry").path(0).path("id").asText(null);
        } catch (Exception e) {
            return null;
        }
    }

    private String extractPhoneNumberId(Map<String, Object> payload) {
        try {
            JsonNode node = objectMapper.valueToTree(payload);
            return node.path("entry").path(0)
                    .path("changes").path(0)
                    .path("value").path("metadata")
                    .path("phone_number_id").asText(null);
        } catch (Exception e) {
            return null;
        }
    }

    private String extractEventType(Map<String, Object> payload) {
        try {
            JsonNode node = objectMapper.valueToTree(payload);
            JsonNode value = node.path("entry").path(0).path("changes").path(0).path("value");
            if (value.has("messages")) return "messages";
            if (value.has("statuses")) return "message_status";
            if (value.has("account_alerts")) return "account_update";
            String field = node.path("entry").path(0).path("changes").path(0).path("field").asText(null);
            return field;
        } catch (Exception e) {
            return null;
        }
    }
}
