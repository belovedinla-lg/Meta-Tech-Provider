package com.smartx.metaprovider.admin;

import com.smartx.metaprovider.admin.dto.CustomerSummaryDto;
import com.smartx.metaprovider.admin.dto.InviteOwnerRequest;
import com.smartx.metaprovider.admin.dto.InviteOwnerResponse;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.security.InvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminController {

    private final CustomerRepository customerRepository;
    private final InvitationService invitationService;
    private final com.smartx.metaprovider.repository.BusinessTokenRepository businessTokenRepository;
    private final com.smartx.metaprovider.meta.MetaApiClient metaApiClient;
    private final com.smartx.metaprovider.security.JwtTokenProvider jwtTokenProvider;
    private final com.smartx.metaprovider.repository.ImpersonationEventRepository impersonationEventRepository;
    private final com.smartx.metaprovider.security.EmailService emailService;

    @GetMapping("/customers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<CustomerSummaryDto>> listCustomers(Pageable pageable) {
        return ResponseEntity.ok(customerRepository.findAllWithWorkflowCount(pageable));
    }

    /**
     * Issue a 1-hour impersonation token an admin can use to view the platform
     * as the owner of a given WABA. The frontend swaps tokens locally and shows
     * a banner; clicking "Stop" restores the admin token. Every action taken
     * during impersonation flows through the impersonation token, so server
     * logs see the admin email + target WABA on the same call — auditable.
     */
    @PostMapping("/customers/{wabaId}/impersonate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<java.util.Map<String, Object>> impersonate(
            @PathVariable String wabaId,
            jakarta.servlet.http.HttpServletRequest request) {
        var customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));

        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        String adminEmail = auth != null && auth.getName() != null ? auth.getName() : "admin";

        // Persist BEFORE returning the token so even if the network drops we have the audit record.
        com.smartx.metaprovider.domain.ImpersonationEvent event =
                com.smartx.metaprovider.domain.ImpersonationEvent.builder()
                        .adminEmail(adminEmail)
                        .targetWabaId(wabaId)
                        .targetBusinessName(customer.getBusinessName())
                        .ipAddress(extractClientIp(request))
                        .userAgent(request.getHeader("User-Agent"))
                        .build();
        impersonationEventRepository.save(event);

        String token = jwtTokenProvider.generateImpersonationToken(adminEmail, wabaId);
        log.info("[IMPERSONATE] eventId={} admin={} → wabaId={} (business={})",
                event.getId(), adminEmail, wabaId, customer.getBusinessName());
        return ResponseEntity.ok(java.util.Map.of(
                "eventId", event.getId(),
                "token", token,
                "wabaId", wabaId,
                "businessName", customer.getBusinessName() == null ? "" : customer.getBusinessName(),
                "expiresInSeconds", 3600));
    }

    /**
     * Record that the admin clicked "Stop impersonation". Idempotent; if the row's
     * ended_at is already set we don't change it. The frontend calls this from
     * the banner before swapping the admin token back in.
     */
    @PostMapping("/impersonations/{id}/stop")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER')")
    public ResponseEntity<Void> stopImpersonation(@PathVariable java.util.UUID id) {
        var event = impersonationEventRepository.findById(id).orElse(null);
        if (event == null) return ResponseEntity.notFound().build();
        if (event.getEndedAt() == null) {
            event.setEndedAt(java.time.Instant.now());
            event.setEndReason("STOPPED");
            impersonationEventRepository.save(event);
            log.info("[IMPERSONATE] stopped eventId={} admin={} waba={}",
                    id, event.getAdminEmail(), event.getTargetWabaId());
        }
        return ResponseEntity.noContent().build();
    }

    /** Audit log of all impersonations (admin-only read). Newest first, capped at 100. */
    @GetMapping("/impersonations")
    @PreAuthorize("hasRole('ADMIN')")
    public java.util.List<ImpersonationEventDto> listImpersonations() {
        return impersonationEventRepository.findTop100ByOrderByStartedAtDesc().stream()
                .map(ImpersonationEventDto::from)
                .toList();
    }

    public record ImpersonationEventDto(
            java.util.UUID id, String adminEmail, String targetWabaId,
            String targetBusinessName,
            java.time.Instant startedAt, java.time.Instant endedAt, String endReason,
            String ipAddress
    ) {
        static ImpersonationEventDto from(com.smartx.metaprovider.domain.ImpersonationEvent e) {
            return new ImpersonationEventDto(
                    e.getId(), e.getAdminEmail(), e.getTargetWabaId(),
                    e.getTargetBusinessName(), e.getStartedAt(), e.getEndedAt(),
                    e.getEndReason(), e.getIpAddress());
        }
    }

    private static String extractClientIp(jakarta.servlet.http.HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) return fwd.split(",")[0].trim();
        return req.getRemoteAddr();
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

    /**
     * Admin creates a new customer record (no WABA attached yet) and invites an owner
     * by email. The owner accepts the invite, sets a password, logs in, and runs
     * embedded signup which attaches a WABA to this customer row.
     */
    @PostMapping("/customers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CreateCustomerResponse> createCustomer(@Valid @RequestBody CreateCustomerRequest req) {
        if (req.getOwnerEmail() == null || req.getOwnerEmail().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "ownerEmail is required");
        }
        if (req.getBusinessName() == null || req.getBusinessName().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "businessName is required");
        }

        com.smartx.metaprovider.domain.Customer customer = com.smartx.metaprovider.domain.Customer.builder()
                .businessName(req.getBusinessName().trim())
                .status(com.smartx.metaprovider.domain.CustomerStatus.CREATED)
                // waba_id and phone_number_id stay null until embedded signup completes
                .build();
        customerRepository.save(customer);

        var invite = invitationService.createOwnerInvitationForCustomer(customer, req.getOwnerEmail().trim());

        log.info("[ADMIN] customer created id={} business='{}' ownerEmail={} emailSent={}",
                customer.getId(), customer.getBusinessName(), req.getOwnerEmail(), invite.emailSent());

        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(
                new CreateCustomerResponse(
                        customer.getId(),
                        customer.getBusinessName(),
                        customer.getStatus().name(),
                        invite.inviteLink(),
                        invite.emailSent()));
    }

    @lombok.Data
    public static class CreateCustomerRequest {
        @jakarta.validation.constraints.NotBlank private String businessName;
        @jakarta.validation.constraints.Email @jakarta.validation.constraints.NotBlank private String ownerEmail;
    }

    public record CreateCustomerResponse(
            java.util.UUID id, String businessName, String status,
            String inviteLink, boolean emailSent) {}

    /**
     * Send a one-off test email so admins can verify SendGrid config without
     * triggering a real invite or password reset.
     */
    @PostMapping("/test-email")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<java.util.Map<String, Object>> sendTestEmail(
            @RequestBody java.util.Map<String, String> body) {
        String to = body == null ? null : body.get("to");
        if (to == null || to.isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "to is required");
        }
        var result = emailService.sendTestEmail(to.trim());
        boolean ok = result.statusCode() >= 200 && result.statusCode() < 300;
        log.info("[ADMIN] test email to={} result={}", to, result.statusCode());
        return ResponseEntity.ok(java.util.Map.of(
                "ok", ok,
                "statusCode", result.statusCode(),
                "message", result.message() == null ? "" : result.message()));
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
