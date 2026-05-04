package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.OnboardingRecord;
import com.smartx.metaprovider.domain.OnboardingStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface OnboardingRecordRepository extends JpaRepository<OnboardingRecord, UUID> {
    Optional<OnboardingRecord> findTopByWabaIdOrderByCreatedAtDesc(String wabaId);
    Optional<OnboardingRecord> findByWabaIdAndIdempotencyKey(String wabaId, String idempotencyKey);
    boolean existsByWabaIdAndStatus(String wabaId, OnboardingStatus status);
}
