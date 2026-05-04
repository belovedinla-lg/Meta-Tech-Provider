package com.smartx.metaprovider.meta.dto;

import lombok.Data;

@Data
public class BusinessTokenDto {
    private String accessToken;
    private String tokenType;
    private Long expiresIn;
}
