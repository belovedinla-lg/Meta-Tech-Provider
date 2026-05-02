package com.smartx.metaprovider.flowengine.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ApiRequestTestRequest {
    private String method;
    @NotBlank
    private String url;
    private String headers;
    private String body;
}
