package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.CheckIn;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface CheckInRepository extends JpaRepository<CheckIn, UUID> {

    List<CheckIn> findTop50ByWabaIdOrderByCreatedAtDesc(String wabaId);

    List<CheckIn> findTop50ByAgentPhoneOrderByCreatedAtDesc(String agentPhone);
}
