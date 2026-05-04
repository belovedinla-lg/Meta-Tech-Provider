package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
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
public interface WebhookEventRepository extends JpaRepository<WebhookEvent, UUID> {

    Page<WebhookEvent> findByWabaIdAndEventTypeAndProcessingStatus(
            String wabaId, String eventType, WebhookProcessingStatus status, Pageable pageable);

    Page<WebhookEvent> findByWabaId(String wabaId, Pageable pageable);

    @Modifying
    @Query("DELETE FROM WebhookEvent w WHERE w.createdAt < :cutoff")
    int deleteByCreatedAtBefore(@Param("cutoff") Instant cutoff);
}
