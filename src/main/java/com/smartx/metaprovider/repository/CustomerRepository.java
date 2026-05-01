package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.admin.dto.CustomerSummaryDto;
import com.smartx.metaprovider.domain.Customer;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface CustomerRepository extends JpaRepository<Customer, UUID> {
    Optional<Customer> findByWabaId(String wabaId);
    boolean existsByWabaId(String wabaId);

    @Query("""
            SELECT new com.smartx.metaprovider.admin.dto.CustomerSummaryDto(
                c.businessName, c.wabaId, c.phoneNumberId, c.fbEmail, c.status, c.createdAt,
                (SELECT COUNT(w) FROM Workflow w WHERE w.wabaId = c.wabaId)
            )
            FROM Customer c
            """)
    Page<CustomerSummaryDto> findAllWithWorkflowCount(Pageable pageable);
}
