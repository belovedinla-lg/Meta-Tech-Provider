package com.smartx.metaprovider.owner.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class InviteAgentResponse {
    private String email;
    private String inviteLink;
    private boolean emailSent;
}
