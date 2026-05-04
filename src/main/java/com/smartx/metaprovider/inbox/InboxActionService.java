package com.smartx.metaprovider.inbox;

import com.smartx.metaprovider.domain.AppUser;
import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.domain.FlowRunStatus;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.FlowRunRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class InboxActionService {

    private static final Duration CUSTOMER_SERVICE_WINDOW = Duration.ofHours(24);

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AppUserRepository appUserRepository;
    private final BusinessTokenRepository businessTokenRepository;
    private final FlowRunRepository flowRunRepository;
    private final com.smartx.metaprovider.repository.TemplateRepository templateRepository;
    private final com.smartx.metaprovider.media.MediaStore mediaStore;
    private final MetaApiClient metaApiClient;
    private final InboxEventPublisher eventPublisher;

    /** Agent sends a free-form text reply. Auto-claims the conversation if bot was handling it. */
    @Transactional
    public Message sendText(Conversation conversation, String agentEmail, String text) {
        if (conversation.getLastInboundAt() == null
                || Duration.between(conversation.getLastInboundAt(), Instant.now()).compareTo(CUSTOMER_SERVICE_WINDOW) > 0) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY,
                    "Free-form text messages are only allowed within 24 hours of the last customer message. Use a template instead.");
        }

        AppUser agent = appUserRepository.findByEmail(agentEmail)
                .orElseThrow(() -> new IllegalStateException("Agent not found: " + agentEmail));

        String accessToken = businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(conversation.getCustomer())
                .map(t -> t.getAccessToken())
                .orElseThrow(() -> new IllegalStateException(
                        "No active access token for customer wabaId=" + conversation.getWabaId()));

        String phoneNumberId = conversation.getCustomer().getPhoneNumberId();
        if (phoneNumberId == null) {
            throw new IllegalStateException("Customer has no phone_number_id; cannot send messages");
        }

        // Auto-claim on send: human jumping in releases the bot.
        if (conversation.getAssignedAgent() == null || conversation.isBotHandling()) {
            conversation.setAssignedAgent(agent);
            conversation.setBotHandling(false);
        }

        MessageResponse response = metaApiClient.sendTextMessage(
                phoneNumberId, conversation.getContactPhone(), text, accessToken);

        Message message = Message.builder()
                .conversation(conversation)
                .direction(MessageDirection.OUTBOUND)
                .type(MessageType.TEXT)
                .content(Map.of(
                        "messaging_product", "whatsapp",
                        "to", conversation.getContactPhone(),
                        "type", "text",
                        "text", Map.of("body", text)))
                .textBody(text)
                .waMessageId(response.getMessageId())
                .status(MessageStatus.SENT)
                .senderUser(agent)
                .build();

        Instant now = Instant.now();
        message.setCreatedAt(now);
        messageRepository.save(message);

        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);

        eventPublisher.publishMessage(conversation, message);
        return message;
    }

    /**
     * Agent picks an approved template (name + language) and fills in variables.
     * Templates are exempt from the 24-hour window — that's the whole reason to use them.
     * Validates the template exists locally and is APPROVED before hitting Meta.
     */
    @Transactional
    public Message sendTemplate(Conversation conversation, String agentEmail,
                                String templateName, String languageCode, java.util.List<String> variables) {
        com.smartx.metaprovider.domain.Template template = templateRepository
                .findByWabaIdAndNameAndLanguageCode(conversation.getWabaId(), templateName, languageCode)
                .orElseThrow(() -> new ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND,
                        "Template " + templateName + " (" + languageCode + ") not found for this WABA."));
        if (!"APPROVED".equalsIgnoreCase(template.getMetaStatus())) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY,
                    "Template status is " + template.getMetaStatus() + ", not APPROVED. Cannot send.");
        }

        AppUser agent = appUserRepository.findByEmail(agentEmail)
                .orElseThrow(() -> new IllegalStateException("Agent not found: " + agentEmail));

        String accessToken = businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(conversation.getCustomer())
                .map(t -> t.getAccessToken())
                .orElseThrow(() -> new IllegalStateException(
                        "No active access token for customer wabaId=" + conversation.getWabaId()));

        String phoneNumberId = conversation.getCustomer().getPhoneNumberId();
        if (phoneNumberId == null) {
            throw new IllegalStateException("Customer has no phone_number_id; cannot send messages");
        }

        // Auto-claim on send.
        if (conversation.getAssignedAgent() == null || conversation.isBotHandling()) {
            conversation.setAssignedAgent(agent);
            conversation.setBotHandling(false);
        }

        // Build Meta components: BODY parameters from the variables list.
        com.smartx.metaprovider.meta.dto.TemplateConfig config = new com.smartx.metaprovider.meta.dto.TemplateConfig();
        config.setTemplateName(templateName);
        config.setLanguageCode(languageCode);
        if (variables != null && !variables.isEmpty()) {
            java.util.List<Map<String, Object>> bodyParams = variables.stream()
                    .map(v -> {
                        Map<String, Object> p = new java.util.HashMap<>();
                        p.put("type", "text");
                        p.put("text", v == null ? "" : v);
                        return p;
                    })
                    .toList();
            Map<String, Object> bodyComponent = new java.util.HashMap<>();
            bodyComponent.put("type", "body");
            bodyComponent.put("parameters", bodyParams);
            config.setComponents(java.util.List.of(bodyComponent));
        }

        MessageResponse response = metaApiClient.sendTemplateMessage(
                phoneNumberId, conversation.getContactPhone(), config, accessToken);

        // Render the template body with the variables filled in for the inbox preview.
        String renderedBody = renderTemplateBody(template.getBodyText(), variables);

        Message message = Message.builder()
                .conversation(conversation)
                .direction(MessageDirection.OUTBOUND)
                .type(MessageType.TEMPLATE)
                .content(Map.of(
                        "messaging_product", "whatsapp",
                        "to", conversation.getContactPhone(),
                        "type", "template",
                        "template_name", templateName,
                        "language", languageCode,
                        "variables", variables == null ? java.util.List.of() : variables))
                .textBody(renderedBody)
                .waMessageId(response.getMessageId())
                .status(MessageStatus.SENT)
                .senderUser(agent)
                .build();

        Instant now = Instant.now();
        message.setCreatedAt(now);
        messageRepository.save(message);

        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);

        eventPublisher.publishMessage(conversation, message);
        return message;
    }

    /** Replace {{1}}, {{2}}… with the corresponding variable. Missing variables stay as the placeholder. */
    private static String renderTemplateBody(String body, java.util.List<String> variables) {
        if (body == null) return "";
        if (variables == null || variables.isEmpty()) return body;
        String out = body;
        for (int i = 0; i < variables.size(); i++) {
            String token = "{{" + (i + 1) + "}}";
            String value = variables.get(i) == null ? "" : variables.get(i);
            out = out.replace(token, value);
        }
        return out;
    }

    /**
     * Agent attaches a file in compose. Same window check + auto-claim as text.
     * Uploads bytes to Meta, sends by media id, persists OUTBOUND row.
     */
    @Transactional
    public Message sendMedia(Conversation conversation, String agentEmail,
                             byte[] bytes, String mimeType, String filename, String caption) {
        if (conversation.getLastInboundAt() == null
                || Duration.between(conversation.getLastInboundAt(), Instant.now()).compareTo(CUSTOMER_SERVICE_WINDOW) > 0) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY,
                    "Media replies are only allowed within 24 hours of the last customer message. Use a template instead.");
        }
        if (bytes == null || bytes.length == 0) {
            throw new ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Empty file");
        }

        AppUser agent = appUserRepository.findByEmail(agentEmail)
                .orElseThrow(() -> new IllegalStateException("Agent not found: " + agentEmail));

        String accessToken = businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(conversation.getCustomer())
                .map(t -> t.getAccessToken())
                .orElseThrow(() -> new IllegalStateException(
                        "No active access token for customer wabaId=" + conversation.getWabaId()));

        String phoneNumberId = conversation.getCustomer().getPhoneNumberId();
        if (phoneNumberId == null) {
            throw new IllegalStateException("Customer has no phone_number_id; cannot send messages");
        }

        if (conversation.getAssignedAgent() == null || conversation.isBotHandling()) {
            conversation.setAssignedAgent(agent);
            conversation.setBotHandling(false);
        }

        String waType = mimeToWaType(mimeType);          // image | video | audio | document
        MessageType msgType = waTypeToMessageType(waType);

        String mediaId = metaApiClient.uploadMediaBytes(
                phoneNumberId, bytes, mimeType, filename, accessToken);
        MessageResponse response = metaApiClient.sendMediaMessageById(
                phoneNumberId, conversation.getContactPhone(), waType, mediaId, caption, accessToken);

        java.util.Map<String, Object> mediaPayload = new java.util.HashMap<>();
        mediaPayload.put("id", mediaId);
        if (filename != null && "document".equals(waType)) mediaPayload.put("filename", filename);
        if (caption != null && !caption.isBlank() && !"audio".equals(waType)) {
            mediaPayload.put("caption", caption);
        }

        Message message = Message.builder()
                .conversation(conversation)
                .direction(MessageDirection.OUTBOUND)
                .type(msgType)
                .content(Map.of(
                        "messaging_product", "whatsapp",
                        "to", conversation.getContactPhone(),
                        "type", waType,
                        waType, mediaPayload))
                .textBody(caption)
                .waMessageId(response.getMessageId())
                .status(MessageStatus.SENT)
                .senderUser(agent)
                .build();

        Instant now = Instant.now();
        message.setCreatedAt(now);
        messageRepository.save(message);

        // Stash bytes locally so the inbox can render the media inline without
        // a round-trip to Meta. Persist after save so we have the message id.
        try {
            mediaStore.save(message.getId(), bytes, mimeType);
        } catch (Exception storeFail) {
            log.warn("[INBOX] Local media cache failed for message={}: {}", message.getId(), storeFail.getMessage());
        }

        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);

        eventPublisher.publishMessage(conversation, message);
        return message;
    }

    private static String mimeToWaType(String mime) {
        if (mime == null) return "document";
        String m = mime.toLowerCase();
        if (m.startsWith("image/")) return "image";
        if (m.startsWith("video/")) return "video";
        if (m.startsWith("audio/")) return "audio";
        return "document";
    }

    private static MessageType waTypeToMessageType(String waType) {
        return switch (waType) {
            case "image"    -> MessageType.IMAGE;
            case "video"    -> MessageType.VIDEO;
            case "audio"    -> MessageType.AUDIO;
            default          -> MessageType.DOCUMENT;
        };
    }

    /** Claim succeeds only when no agent currently owns the conversation. */
    @Transactional
    public Conversation claim(Conversation conversation, String agentEmail) {
        if (conversation.getAssignedAgent() != null) {
            throw new ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Conversation is already owned by " + conversation.getAssignedAgent().getEmail()
                            + ". Use take-over to claim it from them.");
        }
        return assign(conversation, agentEmail);
    }

    /** Take over from the current owner unconditionally. */
    @Transactional
    public Conversation takeOver(Conversation conversation, String agentEmail) {
        return assign(conversation, agentEmail);
    }

    /** Release ownership and resume bot handling. */
    @Transactional
    public Conversation release(Conversation conversation) {
        conversation.setAssignedAgent(null);
        conversation.setBotHandling(true);
        Conversation saved = conversationRepository.save(conversation);
        eventPublisher.publishConversationUpdated(saved);
        return saved;
    }

    private Conversation assign(Conversation conversation, String agentEmail) {
        AppUser agent = appUserRepository.findByEmail(agentEmail)
                .orElseThrow(() -> new IllegalStateException("Agent not found: " + agentEmail));
        conversation.setAssignedAgent(agent);
        conversation.setBotHandling(false);
        Conversation saved = conversationRepository.save(conversation);

        // Human just jumped in — abandon any active bot flow so it stops waiting on user input.
        flowRunRepository.findActiveByConversationId(saved.getId()).ifPresent(run -> {
            run.setStatus(FlowRunStatus.ABANDONED);
            flowRunRepository.save(run);
        });

        eventPublisher.publishConversationUpdated(saved);
        return saved;
    }
}
