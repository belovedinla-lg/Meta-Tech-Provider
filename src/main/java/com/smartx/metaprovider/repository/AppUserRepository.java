package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface AppUserRepository extends JpaRepository<AppUser, UUID> {
    Optional<AppUser> findByEmail(String email);
    boolean existsByEmail(String email);
    java.util.List<AppUser> findByWabaIdOrderByCreatedAtAsc(String wabaId);
}
