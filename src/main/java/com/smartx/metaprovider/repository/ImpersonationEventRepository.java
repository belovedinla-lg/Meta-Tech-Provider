package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.ImpersonationEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ImpersonationEventRepository extends JpaRepository<ImpersonationEvent, UUID> {

    List<ImpersonationEvent> findTop100ByOrderByStartedAtDesc();

    List<ImpersonationEvent> findTop100ByAdminEmailOrderByStartedAtDesc(String adminEmail);

    List<ImpersonationEvent> findTop100ByTargetWabaIdOrderByStartedAtDesc(String targetWabaId);
}
