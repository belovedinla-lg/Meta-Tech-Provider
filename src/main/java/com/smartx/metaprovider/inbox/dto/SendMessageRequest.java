package com.smartx.metaprovider.inbox.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SendMessageRequest {
    @NotBlank
    @Size(max = 4096, message = "Message body cannot exceed 4096 characters")
    private String text;
}
