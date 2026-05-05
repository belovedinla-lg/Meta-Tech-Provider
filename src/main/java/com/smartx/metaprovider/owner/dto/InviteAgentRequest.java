package com.smartx.metaprovider.owner.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class InviteAgentRequest {
    @NotBlank
    @Email
    private String email;
}
