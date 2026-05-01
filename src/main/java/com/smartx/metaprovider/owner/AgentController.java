package com.smartx.metaprovider.owner;

import com.smartx.metaprovider.domain.AppUser;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.owner.dto.AgentSummaryDto;
import com.smartx.metaprovider.owner.dto.InviteAgentRequest;
import com.smartx.metaprovider.owner.dto.InviteAgentResponse;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.security.InvitationService;
import com.smartx.metaprovider.security.MetaUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/agents")
@RequiredArgsConstructor
public class AgentController {

    private final AppUserRepository appUserRepository;
    private final InvitationService invitationService;

    @GetMapping
    @PreAuthorize("hasAnyRole('WABA_OWNER','WABA_AGENT','ADMIN')")
    public ResponseEntity<List<AgentSummaryDto>> listAgents(@AuthenticationPrincipal MetaUserDetails principal) {
        String wabaId = requireWabaId(principal);
        List<AgentSummaryDto> agents = appUserRepository.findByWabaIdOrderByCreatedAtAsc(wabaId).stream()
                .map(AgentSummaryDto::from)
                .toList();
        return ResponseEntity.ok(agents);
    }

    @PostMapping("/invite")
    @PreAuthorize("hasRole('WABA_OWNER')")
    public ResponseEntity<InviteAgentResponse> invite(
            @AuthenticationPrincipal MetaUserDetails principal,
            @Valid @RequestBody InviteAgentRequest request) {
        String wabaId = requireWabaId(principal);
        var result = invitationService.createAgentInvitation(wabaId, request.getEmail());
        return ResponseEntity.ok(new InviteAgentResponse(
                request.getEmail(), result.inviteLink(), result.emailSent()));
    }

    @DeleteMapping("/{userId}")
    @PreAuthorize("hasRole('WABA_OWNER')")
    public ResponseEntity<Void> revoke(
            @AuthenticationPrincipal MetaUserDetails principal,
            @PathVariable UUID userId) {
        String wabaId = requireWabaId(principal);
        AppUser user = appUserRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        if (user.getWabaId() == null || !user.getWabaId().equals(wabaId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        if (user.getEmail().equalsIgnoreCase(principal.getUsername())) {
            // Owners cannot deactivate themselves
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }

        user.setActive(false);
        appUserRepository.save(user);
        return ResponseEntity.noContent().build();
    }

    private static String requireWabaId(MetaUserDetails principal) {
        String wabaId = principal == null ? null : principal.getWabaId();
        if (wabaId == null || wabaId.isBlank()) {
            throw new IllegalStateException("Authenticated user has no wabaId claim");
        }
        return wabaId;
    }
}
