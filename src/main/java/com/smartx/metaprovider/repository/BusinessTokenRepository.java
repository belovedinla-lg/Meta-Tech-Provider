package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.BusinessToken;
import com.smartx.metaprovider.domain.Customer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface BusinessTokenRepository extends JpaRepository<BusinessToken, UUID> {
    Optional<BusinessToken> findTopByCustomerOrderByCreatedAtDesc(Customer customer);
}
