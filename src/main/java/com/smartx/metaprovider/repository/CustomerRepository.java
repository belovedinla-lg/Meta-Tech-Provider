package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Customer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface CustomerRepository extends JpaRepository<Customer, UUID> {
    Optional<Customer> findByWabaId(String wabaId);
    boolean existsByWabaId(String wabaId);
}
