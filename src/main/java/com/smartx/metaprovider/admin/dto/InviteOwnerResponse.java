package com.smartx.metaprovider.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class InviteOwnerResponse {
    private String email;
    /** Always returned so admin can share manually if email delivery failed. */
    private String inviteLink;
    /** True if SendGrid accepted the email. False = SendGrid not configured or rejected. */
    private boolean emailSent;
}
