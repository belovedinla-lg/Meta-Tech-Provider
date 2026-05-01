package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Conversation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface ConversationRepository extends JpaRepository<Conversation, UUID> {
    Optional<Conversation> findByWabaIdAndContactPhone(String wabaId, String contactPhone);
}
