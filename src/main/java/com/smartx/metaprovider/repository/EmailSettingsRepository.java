package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.EmailSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EmailSettingsRepository extends JpaRepository<EmailSettings, Integer> {
    /** Convenience — there's only one row, id=1. */
    default EmailSettings get() {
        return findById(1).orElse(null);
    }
}
