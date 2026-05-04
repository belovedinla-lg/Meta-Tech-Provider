package com.smartx.metaprovider.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "check_in")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class CheckIn {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(name = "waba_id", nullable = false)
    private String wabaId;

    @Column(name = "agent_phone", nullable = false)
    private String agentPhone;

    @Column(nullable = false)
    private Double latitude;

    @Column(nullable = false)
    private Double longitude;

    private String address;

    @Column(name = "location_name")
    private String locationName;

    private String notes;

    /** Geofence evaluation result: OK, OUT_OF_ZONE, NO_RULE. Null until first evaluated. */
    private String status;

    /** Distance to the matched geofence (or to the nearest if none matched). */
    @Column(name = "distance_meters")
    private Integer distanceMeters;

    @Column(name = "matched_geofence_id")
    private java.util.UUID matchedGeofenceId;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}
