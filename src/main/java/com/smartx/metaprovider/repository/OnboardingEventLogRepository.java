package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.OnboardingEventLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.UUID;

@Repository
public interface OnboardingEventLogRepository extends JpaRepository<OnboardingEventLog, UUID> {
    Page<OnboardingEventLog> findByWabaIdOrderByCreatedAtDesc(String wabaId, Pageable pageable);

    @Modifying
    @Query("DELETE FROM OnboardingEventLog l WHERE l.createdAt < :cutoff")
    int deleteByCreatedAtBefore(@Param("cutoff") Instant cutoff);
}
