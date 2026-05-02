package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.FlowRun;
import com.smartx.metaprovider.domain.FlowRunStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface FlowRunRepository extends JpaRepository<FlowRun, UUID> {

    @Query("""
            SELECT fr FROM FlowRun fr
            WHERE fr.conversation.id = :conversationId
              AND fr.status IN (com.smartx.metaprovider.domain.FlowRunStatus.RUNNING,
                                com.smartx.metaprovider.domain.FlowRunStatus.WAITING_FOR_INPUT)
            """)
    Optional<FlowRun> findActiveByConversationId(@Param("conversationId") UUID conversationId);

    List<FlowRun> findByConversationIdAndStatus(UUID conversationId, FlowRunStatus status);
}
