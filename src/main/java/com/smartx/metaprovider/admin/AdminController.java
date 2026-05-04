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
    private final com.smartx.metaprovider.repository.BusinessTokenRepository businessTokenRepository;
    private final com.smartx.metaprovider.meta.MetaApiClient metaApiClient;

    @GetMapping("/customers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<CustomerSummaryDto>> listCustomers(Pageable pageable) {
        return ResponseEntity.ok(customerRepository.findAllWithWorkflowCount(pageable));
    }

    /**
     * Refresh the business_name from Meta for an existing customer. Useful for
     * customers onboarded before this fetch was added (or whose name changed since).
     * Always overwrites — even a real existing name — since this is an explicit action.
     */
    @PostMapping("/customers/{wabaId}/refresh-business-name")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<java.util.Map<String, Object>> refreshBusinessName(@PathVariable String wabaId) {
        var customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));
        var token = businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(customer)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.PRECONDITION_FAILED,
                        "No access token for wabaId=" + wabaId));
        String fetched = metaApiClient.fetchBusinessName(wabaId, token.getAccessToken());
        if (fetched == null) {
            return ResponseEntity.ok(java.util.Map.of("wabaId", wabaId, "status", "no name available"));
        }
        customer.setBusinessName(fetched);
        customerRepository.save(customer);
        return ResponseEntity.ok(java.util.Map.of("wabaId", wabaId, "businessName", fetched));
    }

    /**
     * Re-subscribe an existing WABA to the current set of webhook fields.
     * Useful when we add a new field (like message_template_status_update)
     * after the customer has already onboarded.
     */
    @PostMapping("/customers/{wabaId}/resubscribe-webhook")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<java.util.Map<String, Object>> resubscribe(@PathVariable String wabaId) {
        var customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));
        var token = businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(customer)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.PRECONDITION_FAILED,
                        "No access token for wabaId=" + wabaId));
        // The webhookUrl + verifyToken args aren't actually used by the underlying call
        // (Meta uses what's already configured for the app); pass placeholders.
        metaApiClient.subscribeWebhook(wabaId, token.getAccessToken(), null, null);
        return ResponseEntity.ok(java.util.Map.of("wabaId", wabaId, "status", "resubscribed"));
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
