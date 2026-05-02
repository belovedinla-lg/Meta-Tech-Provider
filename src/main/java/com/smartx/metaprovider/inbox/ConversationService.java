package com.smartx.metaprovider.inbox;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Persists inbound WhatsApp messages into the Conversation/Message model used by
 * the agent inbox. Returns the list of (conversation, message) pairs that were
 * actually created so the caller can decide whether to also fan-out to the bot
 * flow engine (only conversations where bot_handling=true).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ConversationService {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final CustomerRepository customerRepository;
    private final ObjectMapper objectMapper;
    private final InboxEventPublisher eventPublisher;

    public record IngestedMessage(Conversation conversation, Message message) {}

    /**
     * Walk the webhook payload and persist each incoming message + contact name update.
     * Idempotent: messages already stored (by wa_message_id) are skipped.
     */
    @Transactional
    public List<IngestedMessage> ingestInboundMessages(Map<String, Object> payload) {
        JsonNode root = objectMapper.valueToTree(payload);
        String wabaId = root.path("entry").path(0).path("id").asText(null);
        if (wabaId == null) return List.of();

        JsonNode value = root.path("entry").path(0).path("changes").path(0).path("value");
        JsonNode messages = value.path("messages");
        if (!messages.isArray() || messages.isEmpty()) return List.of();

        Optional<Customer> customerOpt = customerRepository.findByWabaId(wabaId);
        if (customerOpt.isEmpty()) {
            log.warn("Inbound message for unknown WABA {}; skipping conversation persistence", wabaId);
            return List.of();
        }
        Customer customer = customerOpt.get();

        // Map contact wa_id → display name from contacts[]
        Map<String, String> contactNames = new java.util.HashMap<>();
        for (JsonNode c : value.path("contacts")) {
            String waId = c.path("wa_id").asText(null);
            String name = c.path("profile").path("name").asText(null);
            if (waId != null && name != null) contactNames.put(waId, name);
        }

        java.util.List<IngestedMessage> ingested = new java.util.ArrayList<>();
        for (JsonNode msg : messages) {
            String waMessageId = msg.path("id").asText(null);
            if (waMessageId == null) continue;
            if (messageRepository.findByWaMessageId(waMessageId).isPresent()) continue; // idempotency

            String fromPhone = msg.path("from").asText(null);
            if (fromPhone == null) continue;

            Conversation conversation = conversationRepository
                    .findByWabaIdAndContactPhone(wabaId, fromPhone)
                    .orElseGet(() -> Conversation.builder()
                            .customer(customer)
                            .wabaId(wabaId)
                            .contactPhone(fromPhone)
                            .lastMessageAt(Instant.now())
                            .build());
            String contactName = contactNames.get(fromPhone);
            if (contactName != null) conversation.setContactName(contactName);

            Instant ts = parseTimestamp(msg.path("timestamp").asText(null));
            conversation.setLastMessageAt(ts);
            conversation.setLastInboundAt(ts);
            conversationRepository.save(conversation);

            Message message = Message.builder()
                    .conversation(conversation)
                    .direction(MessageDirection.INBOUND)
                    .type(parseType(msg.path("type").asText("unknown")))
                    .content(toMap(msg))
                    .textBody(extractTextBody(msg))
                    .waMessageId(waMessageId)
                    .build();
            // Override createdAt with the actual Meta timestamp so ordering is correct.
            message.setCreatedAt(ts);
            messageRepository.save(message);

            ingested.add(new IngestedMessage(conversation, message));
            eventPublisher.publishMessage(conversation, message);
        }
        return ingested;
    }

    private MessageType parseType(String raw) {
        try {
            return MessageType.valueOf(raw.toUpperCase());
        } catch (IllegalArgumentException e) {
            return MessageType.UNKNOWN;
        }
    }

    private String extractTextBody(JsonNode msg) {
        String type = msg.path("type").asText("");
        return switch (type) {
            case "text" -> msg.path("text").path("body").asText(null);
            case "button" -> msg.path("button").path("text").asText(null);
            case "interactive" -> {
                JsonNode interactive = msg.path("interactive");
                String iType = interactive.path("type").asText("");
                yield switch (iType) {
                    case "button_reply" -> interactive.path("button_reply").path("title").asText(null);
                    case "list_reply" -> interactive.path("list_reply").path("title").asText(null);
                    default -> null;
                };
            }
            default -> null;
        };
    }

    private Map<String, Object> toMap(JsonNode node) {
        return objectMapper.convertValue(node, new TypeReference<>() {});
    }

    private Instant parseTimestamp(String raw) {
        if (raw == null || raw.isBlank()) return Instant.now();
        try {
            return Instant.ofEpochSecond(Long.parseLong(raw));
        } catch (NumberFormatException e) {
            return Instant.now();
        }
    }
}
