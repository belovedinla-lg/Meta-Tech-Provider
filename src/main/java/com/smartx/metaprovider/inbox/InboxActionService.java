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
