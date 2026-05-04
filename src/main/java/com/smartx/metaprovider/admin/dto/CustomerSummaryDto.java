package com.smartx.metaprovider.admin.dto;

import com.smartx.metaprovider.domain.CustomerStatus;
import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.Instant;

@Data
@AllArgsConstructor
public class CustomerSummaryDto {
    private String businessName;
    private String wabaId;
    private String phoneNumberId;
    private String fbEmail;
    private CustomerStatus status;
    private Instant createdAt;
    private Long workflowCount;
}
