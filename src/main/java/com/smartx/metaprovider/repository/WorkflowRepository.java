package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Workflow;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface WorkflowRepository extends JpaRepository<Workflow, UUID> {
    List<Workflow> findByWabaIdAndIsActive(String wabaId, boolean isActive);
    Page<Workflow> findByWabaId(String wabaId, Pageable pageable);
    Page<Workflow> findByWabaIdAndIsActive(String wabaId, boolean isActive, Pageable pageable);
    Page<Workflow> findAll(Pageable pageable);
}
