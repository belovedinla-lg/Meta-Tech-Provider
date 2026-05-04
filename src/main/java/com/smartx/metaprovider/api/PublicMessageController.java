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
