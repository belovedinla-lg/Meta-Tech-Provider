package com.smartx.metaprovider.inbox;

import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.inbox.dto.ConversationSummaryDto;
import com.smartx.metaprovider.inbox.dto.MessageDto;
import com.smartx.metaprovider.repository.ConversationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class InboxEventPublisher {

    private final SimpMessagingTemplate messaging;
    private final ConversationRepository conversationRepository;

    /** Push a new message to subscribers of that conversation. */
    public void publishMessage(Conversation conversation, Message message) {
        String dest = "/topic/conversation/" + conversation.getId() + "/messages";
        messaging.convertAndSend(dest, MessageDto.from(message));
        // The list view also needs to know lastMessageAt moved.
        publishConversationUpdated(conversation);
    }

    /** Push a conversation update to subscribers of the WABA-level topic. */
    public void publishConversationUpdated(Conversation conversation) {
        conversationRepository.findSummaryById(conversation.getId()).ifPresent(summary -> {
            String dest = "/topic/waba/" + conversation.getWabaId() + "/conversations";
            messaging.convertAndSend(dest, summary);
        });
    }

    /** Convenience for callers that already have a summary. */
    public void publishConversationUpdated(ConversationSummaryDto summary) {
        String dest = "/topic/waba/" + summary.getWabaId() + "/conversations";
        messaging.convertAndSend(dest, summary);
    }
}
