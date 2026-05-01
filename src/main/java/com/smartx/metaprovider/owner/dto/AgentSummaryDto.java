package com.smartx.metaprovider.owner.dto;

import com.smartx.metaprovider.domain.AppUser;
import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.Instant;
import java.util.UUID;

@Data
@AllArgsConstructor
public class AgentSummaryDto {
    private UUID id;
    private String email;
    private String displayName;
    private String role;
    private boolean active;
    private boolean acceptedInvitation;
    private Instant createdAt;

    public static AgentSummaryDto from(AppUser u) {
        return new AgentSummaryDto(
                u.getId(),
                u.getEmail(),
                u.getDisplayName(),
                u.getRole().name(),
                u.isActive(),
                u.getPasswordHash() != null,
                u.getCreatedAt());
    }
}
