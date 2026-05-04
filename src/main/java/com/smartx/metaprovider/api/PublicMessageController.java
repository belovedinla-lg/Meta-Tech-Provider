package com.smartx.metaprovider.api;

import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.ConversationStatus;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import com.smartx.metaprovider.domain.Template;
import com.smartx.metaprovider.inbox.InboxEventPublisher;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import com.smartx.metaprovider.repository.TemplateRepository;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Public-facing send endpoints called by external systems (PrismOS, finance, SMMS, …)
 * authenticated with API keys. Mirrors the inbox send flow but skips the
 * agent-claim and 24h-window logic for templates (which are exempt anyway).
 *
 * Auth: ROLE_API_KEY OR ROLE_WABA_OWNER. The wabaId on the call must match the key's WABA
 * (enforced by WabaAuthorizationService), so an API key can only message its own customers.
 */
@Slf4j
@RestController
@RequestMapping("/api/v2/messages")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('API_KEY','WABA_OWNER','ADMIN')")
public class PublicMessageController {

    private final CustomerRepository customerRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final BusinessTokenRepository businessTokenRepository;
    private final TemplateRepository templateRepository;
    private final MetaApiClient metaApiClient;
    private final InboxEventPublisher inboxEventPublisher;
    private final WabaAuthorizationService authz;

    /** Free-form text. Subject to the 24h customer-service window — Meta will reject otherwise. */
    @PostMapping("/text")
    @Transactional
    public ResponseEntity<SentDto> sendText(@RequestBody SendTextRequest req) {
        authz.assertAccess(req.wabaId());
        Customer customer = customer(req.wabaId());
        String accessToken = accessToken(customer);
        String to = normalizePhone(req.to());

        MessageResponse resp = metaApiClient.sendTextMessage(
                customer.getPhoneNumberId(), to, req.text(), accessToken);

        Message saved = persistOutbound(customer, to, MessageType.TEXT, Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "text",
                "text", Map.of("body", req.text())
        ), req.text(), resp.getMessageId());
        return ResponseEntity.status(HttpStatus.CREATED).body(SentDto.from(saved));
    }

    /**
     * Reminders / notifications outside the 24h window. Template must already be APPROVED.
     * variables align with {{1}}, {{2}}… in the template body.
     */
    @PostMapping("/template")
    @Transactional
    public ResponseEntity<SentDto> sendTemplate(@RequestBody SendTemplateRequest req) {
        authz.assertAccess(req.wabaId());
        Customer customer = customer(req.wabaId());
        Template template = templateRepository
                .findByWabaIdAndNameAndLanguageCode(req.wabaId(), req.templateName(), req.languageCode())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Template " + req.templateName() + " (" + req.languageCode() + ") not found for this WABA."));
        if (!"APPROVED".equalsIgnoreCase(template.getMetaStatus())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Template status is " + template.getMetaStatus() + ", not APPROVED.");
        }

        String accessToken = accessToken(customer);
        String to = normalizePhone(req.to());

        TemplateConfig config = new TemplateConfig();
        config.setTemplateName(req.templateName());
        config.setLanguageCode(req.languageCode());
        if (req.variables() != null && !req.variables().isEmpty()) {
            List<Map<String, Object>> bodyParams = req.variables().stream()
                    .map(v -> {
                        Map<String, Object> p = new java.util.HashMap<>();
                        p.put("type", "text");
                        p.put("text", v == null ? "" : v);
                        return p;
                    })
                    .toList();
            Map<String, Object> bodyComp = new java.util.HashMap<>();
            bodyComp.put("type", "body");
            bodyComp.put("parameters", bodyParams);
            config.setComponents(List.of(bodyComp));
        }

        MessageResponse resp = metaApiClient.sendTemplateMessage(
                customer.getPhoneNumberId(), to, config, accessToken);

        String renderedBody = renderTemplateBody(template.getBodyText(), req.variables());

        Message saved = persistOutbound(customer, to, MessageType.TEMPLATE, Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "template",
                "template_name", req.templateName(),
                "language", req.languageCode(),
                "variables", req.variables() == null ? List.of() : req.variables()
        ), renderedBody, resp.getMessageId());
        log.info("[API_V2] sendTemplate waba={} to={} template={} → {}",
                req.wabaId(), to, req.templateName(), saved.getWaMessageId());
        return ResponseEntity.status(HttpStatus.CREATED).body(SentDto.from(saved));
    }

    /**
     * Send a media message (image/video/audio/document). Multipart upload — the
     * file bytes are uploaded to Meta first, then a send-by-id call delivers it.
     * This guarantees in-order delivery vs. URL-based sends, which Meta would
     * fetch asynchronously.
     */
    @PostMapping(value = "/media", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<SentDto> sendMedia(
            @RequestParam("wabaId") String wabaId,
            @RequestParam("to") String to,
            @org.springframework.web.bind.annotation.RequestPart("file")
                    org.springframework.web.multipart.MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam(value = "type", required = false) String typeOverride
    ) throws java.io.IOException {
        authz.assertAccess(wabaId);
        Customer customer = customer(wabaId);
        String accessToken = accessToken(customer);
        String normalizedTo = normalizePhone(to);

        String mime = file.getContentType();
        String waType = typeOverride != null && !typeOverride.isBlank()
                ? typeOverride.toLowerCase()
                : mimeToWaType(mime);

        byte[] bytes = file.getBytes();
        String mediaId = metaApiClient.uploadMediaBytes(
                customer.getPhoneNumberId(), bytes, mime, file.getOriginalFilename(), accessToken);
        MessageResponse resp = metaApiClient.sendMediaMessageById(
                customer.getPhoneNumberId(), normalizedTo, waType, mediaId, caption, accessToken);

        java.util.Map<String, Object> mediaPayload = new java.util.HashMap<>();
        mediaPayload.put("id", mediaId);
        if (caption != null && !caption.isBlank() && !"audio".equals(waType)) {
            mediaPayload.put("caption", caption);
        }
        if (file.getOriginalFilename() != null && "document".equals(waType)) {
            mediaPayload.put("filename", file.getOriginalFilename());
        }

        Message saved = persistOutbound(customer, normalizedTo, waTypeToMessageType(waType), Map.of(
                "messaging_product", "whatsapp",
                "to", normalizedTo,
                "type", waType,
                waType, mediaPayload
        ), caption, resp.getMessageId());
        log.info("[API_V2] sendMedia waba={} to={} type={} → {}",
                wabaId, normalizedTo, waType, saved.getWaMessageId());
        return ResponseEntity.status(HttpStatus.CREATED).body(SentDto.from(saved));
    }

    /**
     * Send media by URL — JSON alternative to the multipart upload. We download
     * the URL ourselves and upload to Meta to guarantee in-order delivery; if
     * download fails we fall back to letting Meta fetch the URL directly.
     */
    @PostMapping(value = "/media-url", consumes = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Transactional
    public ResponseEntity<SentDto> sendMediaByUrl(@RequestBody SendMediaUrlRequest req) {
        authz.assertAccess(req.wabaId());
        if (req.mediaUrl() == null || req.mediaUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "mediaUrl is required");
        }
        Customer customer = customer(req.wabaId());
        String accessToken = accessToken(customer);
        String normalizedTo = normalizePhone(req.to());
        String waType = (req.type() != null && !req.type().isBlank())
                ? req.type().toLowerCase()
                : inferMediaTypeFromUrl(req.mediaUrl());

        MessageResponse resp;
        try {
            String mediaId = metaApiClient.uploadMediaFromUrl(
                    customer.getPhoneNumberId(), req.mediaUrl(), accessToken);
            resp = metaApiClient.sendMediaMessageById(
                    customer.getPhoneNumberId(), normalizedTo, waType, mediaId, req.caption(), accessToken);
        } catch (Exception uploadFail) {
            // Fallback: let Meta fetch the URL itself. Slower delivery, possibly out of order vs. subsequent sends.
            log.warn("[API_V2] media upload-from-url failed, falling back to URL send: {}", uploadFail.getMessage());
            resp = metaApiClient.sendMediaMessage(
                    customer.getPhoneNumberId(), normalizedTo, waType, req.mediaUrl(), req.caption(), accessToken);
        }

        java.util.Map<String, Object> mediaPayload = new java.util.HashMap<>();
        mediaPayload.put("link", req.mediaUrl());
        if (req.caption() != null && !req.caption().isBlank() && !"audio".equals(waType)) {
            mediaPayload.put("caption", req.caption());
        }

        Message saved = persistOutbound(customer, normalizedTo, waTypeToMessageType(waType), Map.of(
                "messaging_product", "whatsapp",
                "to", normalizedTo,
                "type", waType,
                waType, mediaPayload
        ), req.caption(), resp.getMessageId());
        log.info("[API_V2] sendMediaByUrl waba={} to={} type={} url={} → {}",
                req.wabaId(), normalizedTo, waType, req.mediaUrl(), saved.getWaMessageId());
        return ResponseEntity.status(HttpStatus.CREATED).body(SentDto.from(saved));
    }

    private static String inferMediaTypeFromUrl(String url) {
        if (url == null) return "document";
        String lower = url.toLowerCase().split("[?#]")[0];
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png")
                || lower.endsWith(".gif") || lower.endsWith(".webp")) return "image";
        if (lower.endsWith(".mp4") || lower.endsWith(".3gp") || lower.endsWith(".3gpp")) return "video";
        if (lower.endsWith(".mp3") || lower.endsWith(".aac") || lower.endsWith(".ogg")
                || lower.endsWith(".amr") || lower.endsWith(".m4a")) return "audio";
        return "document";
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

    // ── Helpers ─────────────────────────────────────────────────────────────

    private Customer customer(String wabaId) {
        return customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));
    }

    private String accessToken(Customer c) {
        return businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(c)
                .map(t -> t.getAccessToken())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.PRECONDITION_FAILED,
                        "No access token for wabaId=" + c.getWabaId()));
    }

    /** Strip leading '+' and any non-digit. WhatsApp wants digits only. */
    private static String normalizePhone(String to) {
        if (to == null) return "";
        return to.replaceAll("[^0-9]", "");
    }

    /**
     * Persist an OUTBOUND row scoped to the contact's conversation, auto-creating
     * the conversation if this is the first interaction. The bot stays "off" since
     * an external system, not an agent or flow, sent this.
     */
    private Message persistOutbound(Customer customer, String to, MessageType type,
                                    Map<String, Object> content, String textBody, String waMessageId) {
        Conversation conversation = conversationRepository
                .findByWabaIdAndContactPhone(customer.getWabaId(), to)
                .orElseGet(() -> conversationRepository.save(Conversation.builder()
                        .customer(customer)
                        .wabaId(customer.getWabaId())
                        .contactPhone(to)
                        .status(ConversationStatus.OPEN)
                        .botHandling(false)
                        .lastMessageAt(Instant.now())
                        .build()));

        Message message = Message.builder()
                .conversation(conversation)
                .direction(MessageDirection.OUTBOUND)
                .type(type)
                .content(content)
                .textBody(textBody)
                .waMessageId(waMessageId)
                .status(MessageStatus.SENT)
                .build();
        Instant now = Instant.now();
        message.setCreatedAt(now);
        messageRepository.save(message);

        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);

        inboxEventPublisher.publishMessage(conversation, message);
        return message;
    }

    /** Replace {{1}}, {{2}}… with the matching variable so the inbox preview reads naturally. */
    private static String renderTemplateBody(String body, List<String> variables) {
        if (body == null) return "";
        if (variables == null || variables.isEmpty()) return body;
        String out = body;
        for (int i = 0; i < variables.size(); i++) {
            String token = "{{" + (i + 1) + "}}";
            out = out.replace(token, variables.get(i) == null ? "" : variables.get(i));
        }
        return out;
    }

    // ── DTOs ─────────────────────────────────────────────────────────────────

    public record SendTextRequest(String wabaId, String to, String text) {}
    public record SendMediaUrlRequest(String wabaId, String to, String mediaUrl,
                                      String caption, String type) {}
    public record SendTemplateRequest(String wabaId, String to, String templateName,
                                      String languageCode, List<String> variables) {}

    public record SentDto(java.util.UUID id, String waMessageId, String status,
                          String to, String type, Instant createdAt) {
        static SentDto from(Message m) {
            return new SentDto(m.getId(), m.getWaMessageId(),
                    m.getStatus() == null ? null : m.getStatus().name(),
                    m.getConversation().getContactPhone(), m.getType().name(), m.getCreatedAt());
        }
    }
}
