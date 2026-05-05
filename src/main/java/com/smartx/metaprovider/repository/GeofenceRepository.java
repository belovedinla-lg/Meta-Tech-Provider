package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Geofence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface GeofenceRepository extends JpaRepository<Geofence, UUID> {

    List<Geofence> findByWabaIdOrderByCreatedAtDesc(String wabaId);

    /** Geofences applicable to this (waba, agent_phone): exact match OR null = all agents. */
    @Query("""
            SELECT g FROM Geofence g
            WHERE g.wabaId = :wabaId
              AND (g.agentPhone IS NULL OR g.agentPhone = :agentPhone)
            """)
    List<Geofence> findApplicable(@Param("wabaId") String wabaId,
                                  @Param("agentPhone") String agentPhone);
}
