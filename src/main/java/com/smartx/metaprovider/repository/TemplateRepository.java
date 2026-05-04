package com.smartx.metaprovider.repository;

import com.smartx.metaprovider.domain.Template;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface TemplateRepository extends JpaRepository<Template, UUID> {

    List<Template> findByWabaIdOrderByCreatedAtDesc(String wabaId);

    Optional<Template> findByWabaIdAndNameAndLanguageCode(String wabaId, String name, String languageCode);
}
