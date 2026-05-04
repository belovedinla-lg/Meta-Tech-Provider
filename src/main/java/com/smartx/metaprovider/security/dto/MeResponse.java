package com.smartx.metaprovider.security.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class MeResponse {
    private String email;
    private String displayName;
    private String role;
    private String wabaId;
}
