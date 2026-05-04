package com.smartx.metaprovider.inbox.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

@Data
@AllArgsConstructor
public class ConversationSearchResultDto {
    private UUID messageId;
    private UUID conversationId;
    private String contactPhone;
    private String contactName;
    private String textBody;
    private Instant createdAt;
}
