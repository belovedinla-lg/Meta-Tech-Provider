package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.inbox.dto.ConversationSearchResultDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface MessageRepository extends JpaRepository<Message, UUID> {
    Optional<Message> findByWaMessageId(String waMessageId);

    Page<Message> findByConversationIdOrderByCreatedAtAsc(UUID conversationId, Pageable pageable);

    /**
     * Full-text search messages by their `text_body` (search_vector index). Matches the
     * caller's WABA scope; admin callers pass null for {@code wabaId} to search across all WABAs.
     */
    @Query(value = """
            SELECT m.id AS messageId,
                   c.id AS conversationId,
                   c.contact_phone AS contactPhone,
                   c.contact_name AS contactName,
                   m.text_body AS textBody,
                   m.created_at AS createdAt
            FROM message m
            JOIN conversation c ON c.id = m.conversation_id
            WHERE (:wabaId IS NULL OR c.waba_id = :wabaId)
              AND m.text_body IS NOT NULL
              AND m.search_vector @@ websearch_to_tsquery('english', :q)
            ORDER BY m.created_at DESC
            LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<Object[]> searchMessages(
            @Param("wabaId") String wabaId,
            @Param("q") String q,
            @Param("limit") int limit,
            @Param("offset") int offset);
}
