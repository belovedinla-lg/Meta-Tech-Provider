package com.smartx.metaprovider.admin;

import com.smartx.metaprovider.admin.dto.CustomerSummaryDto;
import com.smartx.metaprovider.admin.dto.InviteOwnerRequest;
import com.smartx.metaprovider.admin.dto.InviteOwnerResponse;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.security.InvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminController {

    private final CustomerRepository customerRepository;
    private final InvitationService invitationService;

    @GetMapping("/customers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<CustomerSummaryDto>> listCustomers(Pageable pageable) {
        return ResponseEntity.ok(customerRepository.findAllWithWorkflowCount(pageable));
    }

    @PostMapping("/customers/{wabaId}/invite-owner")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<InviteOwnerResponse> inviteOwner(
            @PathVariable String wabaId,
            @Valid @RequestBody InviteOwnerRequest request) {
        var result = invitationService.createOwnerInvitation(wabaId, request.getEmail());
        return ResponseEntity.ok(new InviteOwnerResponse(
                request.getEmail(), result.inviteLink(), result.emailSent()));
    }
}
