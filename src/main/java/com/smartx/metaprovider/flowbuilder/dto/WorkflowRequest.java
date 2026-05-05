package com.smartx.metaprovider.flowbuilder.dto;

import com.smartx.metaprovider.domain.TriggerType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class WorkflowRequest {

    @NotBlank(message = "wabaId is required")
    private String wabaId;

    @NotBlank(message = "name is required")
    private String name;

    @NotNull(message = "triggerType is required")
    private TriggerType triggerType;

    private Map<String, Object> triggerConfig = Map.of();

    @NotEmpty(message = "At least one action is required")
    private List<Map<String, Object>> actions;

    private String fallbackMessage;
}
