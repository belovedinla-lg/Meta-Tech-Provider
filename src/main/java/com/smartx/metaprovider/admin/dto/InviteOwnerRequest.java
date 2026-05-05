package com.smartx.metaprovider.admin.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class InviteOwnerRequest {
    @NotBlank
    @Email
    private String email;
}
