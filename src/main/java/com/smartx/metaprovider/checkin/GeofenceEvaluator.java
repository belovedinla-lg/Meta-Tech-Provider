package com.smartx.metaprovider.checkin;

import com.smartx.metaprovider.domain.Geofence;
import com.smartx.metaprovider.repository.GeofenceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

/**
 * Decides whether a (lat, lng) check-in falls inside one of the geofences
 * applicable to (waba, agent). Pure spherical Earth math — Haversine.
 */
@Service
@RequiredArgsConstructor
public class GeofenceEvaluator {

    private static final double EARTH_RADIUS_METERS = 6_371_000.0;

    private final GeofenceRepository geofenceRepository;

    public record Result(String status, Integer distanceMeters, UUID matchedGeofenceId) {}

    public Result evaluate(String wabaId, String agentPhone, double lat, double lng) {
        List<Geofence> applicable = geofenceRepository.findApplicable(wabaId, agentPhone);
        if (applicable.isEmpty()) {
            return new Result("NO_RULE", null, null);
        }

        Geofence nearest = null;
        double nearestDistance = Double.MAX_VALUE;
        Geofence matched = null;
        double matchedDistance = 0.0;

        for (Geofence g : applicable) {
            double d = haversineMeters(lat, lng, g.getCenterLat(), g.getCenterLng());
            if (d < nearestDistance) {
                nearest = g;
                nearestDistance = d;
            }
            if (d <= g.getRadiusMeters() && (matched == null || d < matchedDistance)) {
                matched = g;
                matchedDistance = d;
            }
        }

        if (matched != null) {
            return new Result("OK", (int) Math.round(matchedDistance), matched.getId());
        }
        return new Result("OUT_OF_ZONE", (int) Math.round(nearestDistance), nearest == null ? null : nearest.getId());
    }

    private static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return EARTH_RADIUS_METERS * c;
    }
}
