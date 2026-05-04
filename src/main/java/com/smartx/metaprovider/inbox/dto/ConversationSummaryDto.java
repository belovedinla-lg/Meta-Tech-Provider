package com.smartx.metaprovider.inbox.dto;

import com.smartx.metaprovider.domain.ConversationStatus;
import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

@Data
@AllArgsConstructor
public class ConversationSummaryDto {
    private UUID id;
    private String wabaId;
    private String contactPhone;
    private String contactName;
    private ConversationStatus status;
    private boolean botHandling;
    private Instant lastMessageAt;
    private Instant lastInboundAt;
    private UUID assignedAgentId;
    private String assignedAgentEmail;
    private String assignedAgentName;
}
