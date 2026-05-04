package com.smartx.metaprovider.web;

import com.smartx.metaprovider.domain.CheckIn;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.repository.CheckInRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/checkins")
@RequiredArgsConstructor
public class CheckInController {

    private final CheckInRepository checkInRepository;
    private final CustomerRepository customerRepository;
    private final com.smartx.metaprovider.checkin.GeofenceEvaluator geofenceEvaluator;

    /**
     * Called by the agent-check-in flow's apiRequest action. Resolves customer from
     * waba_id, persists the check-in. Public endpoint — no auth — so the flow's
     * outbound HTTP call lands without juggling tokens. Caller controls what
     * waba_id / agent_phone go in, so this trusts the body.
     */
    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        String wabaId = stringOrNull(body.get("waba_id"));
        String agentPhone = stringOrNull(body.get("agent_phone"));
        Double latitude = numberOrNull(body.get("latitude"));
        Double longitude = numberOrNull(body.get("longitude"));

        if (wabaId == null || agentPhone == null || latitude == null || longitude == null) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "waba_id, agent_phone, latitude, longitude are required"));
        }

        Customer customer = customerRepository.findByWabaId(wabaId).orElse(null);
        if (customer == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown waba_id: " + wabaId));
        }

        var verdict = geofenceEvaluator.evaluate(wabaId, agentPhone, latitude, longitude);

        CheckIn ci = CheckIn.builder()
                .customer(customer)
                .wabaId(wabaId)
                .agentPhone(agentPhone)
                .latitude(latitude)
                .longitude(longitude)
                .address(stringOrNull(body.get("address")))
                .locationName(stringOrNull(body.get("location_name")))
                .notes(stringOrNull(body.get("notes")))
                .status(verdict.status())
                .distanceMeters(verdict.distanceMeters())
                .matchedGeofenceId(verdict.matchedGeofenceId())
                .build();
        checkInRepository.save(ci);

        log.info("[CHECK_IN] saved id={} agent={} lat={} lng={} geofence={} ({}m)",
                ci.getId(), agentPhone, latitude, longitude,
                verdict.status(), verdict.distanceMeters());
        return ResponseEntity.ok(Map.of(
                "id", ci.getId(),
                "status", "logged",
                "geofenceStatus", verdict.status(),
                "distanceMeters", verdict.distanceMeters() == null ? -1 : verdict.distanceMeters()));
    }

    /** Recent check-ins for one WABA. Returns a flat DTO to avoid serializing the lazy customer proxy. */
    @GetMapping
    public List<CheckInDto> recent(@RequestParam String wabaId) {
        List<CheckIn> rows = checkInRepository.findTop50ByWabaIdOrderByCreatedAtDesc(wabaId);
        log.info("[CHECK_IN] GET wabaId={} returning {} rows", wabaId, rows.size());
        return rows.stream().map(CheckInDto::from).toList();
    }

    public record CheckInDto(
            java.util.UUID id,
            String wabaId,
            String agentPhone,
            Double latitude,
            Double longitude,
            String address,
            String locationName,
            String notes,
            String status,
            Integer distanceMeters,
            java.util.UUID matchedGeofenceId,
            java.time.Instant createdAt
    ) {
        static CheckInDto from(CheckIn c) {
            return new CheckInDto(c.getId(), c.getWabaId(), c.getAgentPhone(),
                    c.getLatitude(), c.getLongitude(), c.getAddress(),
                    c.getLocationName(), c.getNotes(),
                    c.getStatus(), c.getDistanceMeters(), c.getMatchedGeofenceId(),
                    c.getCreatedAt());
        }
    }

    private static String stringOrNull(Object v) {
        if (v == null) return null;
        String s = v.toString().trim();
        return s.isEmpty() || "null".equals(s) ? null : s;
    }

    private static Double numberOrNull(Object v) {
        if (v == null) return null;
        if (v instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(v.toString().trim()); }
        catch (NumberFormatException e) { return null; }
    }
}
