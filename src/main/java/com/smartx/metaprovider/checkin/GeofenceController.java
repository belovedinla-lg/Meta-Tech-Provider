package com.smartx.metaprovider.checkin;

import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.Geofence;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.GeofenceRepository;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/geofences")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER')")
public class GeofenceController {

    private final GeofenceRepository geofenceRepository;
    private final CustomerRepository customerRepository;
    private final WabaAuthorizationService authz;

    @GetMapping
    public List<GeofenceDto> list(@RequestParam String wabaId) {
        authz.assertAccess(wabaId);
        return geofenceRepository.findByWabaIdOrderByCreatedAtDesc(wabaId).stream()
                .map(GeofenceDto::from).toList();
    }

    @PostMapping
    public ResponseEntity<GeofenceDto> create(@RequestBody CreateRequest req) {
        authz.assertAccess(req.wabaId());
        Customer customer = customerRepository.findByWabaId(req.wabaId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown wabaId: " + req.wabaId()));

        Geofence g = Geofence.builder()
                .customer(customer)
                .wabaId(req.wabaId())
                .name(req.name())
                .agentPhone(emptyToNull(req.agentPhone()))
                .centerLat(req.centerLat())
                .centerLng(req.centerLng())
                .radiusMeters(req.radiusMeters())
                .build();
        geofenceRepository.save(g);
        return ResponseEntity.status(HttpStatus.CREATED).body(GeofenceDto.from(g));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        Geofence g = geofenceRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Geofence not found"));
        authz.assertAccess(g.getWabaId());
        geofenceRepository.delete(g);
        return ResponseEntity.noContent().build();
    }

    private static String emptyToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    public record CreateRequest(
            @NotBlank String wabaId,
            @NotBlank String name,
            String agentPhone,
            @NotNull Double centerLat,
            @NotNull Double centerLng,
            @NotNull @Positive Integer radiusMeters
    ) {}

    public record GeofenceDto(
            UUID id, String wabaId, String name, String agentPhone,
            Double centerLat, Double centerLng, Integer radiusMeters, Instant createdAt
    ) {
        static GeofenceDto from(Geofence g) {
            return new GeofenceDto(g.getId(), g.getWabaId(), g.getName(), g.getAgentPhone(),
                    g.getCenterLat(), g.getCenterLng(), g.getRadiusMeters(), g.getCreatedAt());
        }
    }
}
