package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.ConversationStatus;
import com.smartx.metaprovider.inbox.dto.ConversationSummaryDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface ConversationRepository extends JpaRepository<Conversation, UUID> {
    Optional<Conversation> findByWabaIdAndContactPhone(String wabaId, String contactPhone);

    @Query("""
            SELECT new com.smartx.metaprovider.inbox.dto.ConversationSummaryDto(
                c.id, c.wabaId, c.contactPhone, c.contactName, c.status, c.botHandling,
                c.lastMessageAt, c.lastInboundAt,
                aa.id, aa.email, aa.displayName
            )
            FROM Conversation c
            LEFT JOIN c.assignedAgent aa
            WHERE c.wabaId = COALESCE(:wabaId, c.wabaId)
              AND c.status = COALESCE(:status, c.status)
              AND (:assigneeFilter = 'ALL'
                   OR (:assigneeFilter = 'UNASSIGNED' AND aa IS NULL)
                   OR (:assigneeFilter = 'ASSIGNED_TO' AND aa.id = :assigneeId))
            """)
    Page<ConversationSummaryDto> search(
            @Param("wabaId") String wabaId,
            @Param("status") ConversationStatus status,
            @Param("assigneeFilter") String assigneeFilter,
            @Param("assigneeId") UUID assigneeId,
            Pageable pageable);

    @Query("""
            SELECT new com.smartx.metaprovider.inbox.dto.ConversationSummaryDto(
                c.id, c.wabaId, c.contactPhone, c.contactName, c.status, c.botHandling,
                c.lastMessageAt, c.lastInboundAt,
                aa.id, aa.email, aa.displayName
            )
            FROM Conversation c
            LEFT JOIN c.assignedAgent aa
            WHERE c.id = :id
            """)
    Optional<ConversationSummaryDto> findSummaryById(@Param("id") UUID id);
}
