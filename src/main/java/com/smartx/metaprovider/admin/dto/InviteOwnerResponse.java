package com.smartx.metaprovider.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class InviteOwnerResponse {
    private String email;
    /** Pre-email v1c, the link is returned directly so admin can share it manually. */
    private String inviteLink;
}
