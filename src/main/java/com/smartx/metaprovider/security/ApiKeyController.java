package com.smartx.metaprovider.security;

import com.smartx.metaprovider.domain.ApiKey;
import com.smartx.metaprovider.domain.AppUser;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.repository.ApiKeyRepository;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Manage API keys used by external systems to send messages on behalf of a WABA.
 * Locked to ADMIN + WABA_OWNER (agents shouldn't issue server-to-server credentials).
 */
@RestController
@RequestMapping("/api/v1/api-keys")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER')")
public class ApiKeyController {

    private final ApiKeyService apiKeyService;
    private final ApiKeyRepository apiKeyRepository;
    private final CustomerRepository customerRepository;
    private final AppUserRepository appUserRepository;
    private final WabaAuthorizationService authz;

    @GetMapping
    public List<ApiKeyDto> list(@RequestParam String wabaId) {
        authz.assertAccess(wabaId);
        return apiKeyRepository.findByWabaIdOrderByCreatedAtDesc(wabaId).stream()
                .map(ApiKeyDto::from).toList();
    }

    /** Issuance is the only place the full token is ever returned. UI should display once and clear. */
    @PostMapping
    public ResponseEntity<IssuedKeyDto> issue(@RequestBody CreateRequest req) {
        authz.assertAccess(req.wabaId());
        Customer customer = customerRepository.findByWabaId(req.wabaId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown wabaId: " + req.wabaId()));

        AppUser createdBy = currentUserEmail()
                .flatMap(appUserRepository::findByEmail)
                .orElse(null);

        ApiKeyService.IssuedKey issued = apiKeyService.issue(customer, req.name(), createdBy);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new IssuedKeyDto(ApiKeyDto.from(issued.row()), issued.fullToken()));
    }

    @PostMapping("/{id}/revoke")
    public ResponseEntity<Void> revoke(@PathVariable UUID id) {
        ApiKey k = apiKeyRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "API key not found"));
        authz.assertAccess(k.getWabaId());
        apiKeyService.revoke(id);
        return ResponseEntity.noContent().build();
    }

    private static java.util.Optional<String> currentUserEmail() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof MetaUserDetails u)) return java.util.Optional.empty();
        String name = u.getUsername();
        return name != null && name.contains("@") ? java.util.Optional.of(name) : java.util.Optional.empty();
    }

    public record CreateRequest(@NotBlank String wabaId, @NotBlank String name) {}

    public record ApiKeyDto(
            UUID id, String wabaId, String name, String keyPrefix,
            Instant createdAt, Instant lastUsedAt, Instant revokedAt
    ) {
        static ApiKeyDto from(ApiKey k) {
            return new ApiKeyDto(k.getId(), k.getWabaId(), k.getName(), k.getKeyPrefix(),
                    k.getCreatedAt(), k.getLastUsedAt(), k.getRevokedAt());
        }
    }

    /** Returned exactly once when the key is created — caller must surface the token to the user. */
    public record IssuedKeyDto(ApiKeyDto key, String token) {}
}
