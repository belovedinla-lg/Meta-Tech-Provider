package com.smartx.metaprovider.inbox.dto;

import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Data
@AllArgsConstructor
public class MessageDto {
    private UUID id;
    private MessageDirection direction;
    private MessageType type;
    private Map<String, Object> content;
    private String textBody;
    private MessageStatus status;
    private String waMessageId;
    private Instant createdAt;
    private String senderUserEmail;
    private String senderUserName;

    public static MessageDto from(Message m) {
        return new MessageDto(
                m.getId(),
                m.getDirection(),
                m.getType(),
                m.getContent(),
                m.getTextBody(),
                m.getStatus(),
                m.getWaMessageId(),
                m.getCreatedAt(),
                m.getSenderUser() == null ? null : m.getSenderUser().getEmail(),
                m.getSenderUser() == null ? null : m.getSenderUser().getDisplayName());
    }
}
