package com.smartx.metaprovider.owner;

import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.security.MetaUserDetails;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * Per-WABA "no flow matched" fallback. When inbound text doesn't match any
 * workflow trigger and the bot is still handling the chat, the engine sends
 * this message instead of going silent.
 */
@RestController
@RequestMapping("/api/v1/fallback")
@RequiredArgsConstructor
public class FallbackController {

    private final CustomerRepository customerRepository;

    @GetMapping
    @PreAuthorize("hasAnyRole('WABA_OWNER','ADMIN')")
    public ResponseEntity<FallbackDto> get(@AuthenticationPrincipal MetaUserDetails principal) {
        Customer customer = loadCustomer(principal);
        return ResponseEntity.ok(new FallbackDto(
                Boolean.TRUE.equals(customer.getFallbackEnabled()),
                customer.getFallbackMessage()));
    }

    @PutMapping
    @PreAuthorize("hasAnyRole('WABA_OWNER','ADMIN')")
    public ResponseEntity<FallbackDto> update(
            @AuthenticationPrincipal MetaUserDetails principal,
            @Valid @RequestBody FallbackDto body) {
        Customer customer = loadCustomer(principal);
        customer.setFallbackEnabled(body.enabled());
        customer.setFallbackMessage(body.message());
        customerRepository.save(customer);
        return ResponseEntity.ok(new FallbackDto(
                Boolean.TRUE.equals(customer.getFallbackEnabled()),
                customer.getFallbackMessage()));
    }

    private Customer loadCustomer(MetaUserDetails principal) {
        String wabaId = principal == null ? null : principal.getWabaId();
        if (wabaId == null || wabaId.isBlank()) {
            throw new IllegalStateException("Authenticated user has no wabaId claim");
        }
        return customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found for waba: " + wabaId));
    }

    public record FallbackDto(boolean enabled, @Size(max = 4096) String message) {}
}
