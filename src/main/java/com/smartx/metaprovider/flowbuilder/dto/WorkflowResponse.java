package com.smartx.metaprovider.flowbuilder.dto;

import com.smartx.metaprovider.domain.TriggerType;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Data
@Builder
public class WorkflowResponse {
    private UUID id;
    private String wabaId;
    private String name;
    private TriggerType triggerType;
    private Map<String, Object> triggerConfig;
    private List<Map<String, Object>> actions;
    private boolean isActive;
    private String fallbackMessage;
    private Instant createdAt;
    private Instant updatedAt;
}
