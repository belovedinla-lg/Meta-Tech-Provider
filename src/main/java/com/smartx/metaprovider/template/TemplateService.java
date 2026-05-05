package com.smartx.metaprovider.template;

import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.Template;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.TemplateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class TemplateService {

    private final TemplateRepository templateRepository;
    private final CustomerRepository customerRepository;
    private final BusinessTokenRepository businessTokenRepository;
    private final MetaApiClient metaApiClient;

    public List<Template> list(String wabaId) {
        return templateRepository.findByWabaIdOrderByCreatedAtDesc(wabaId);
    }

    /** Submit to Meta and persist locally. The Meta call is the source of truth — if it 4xx's, no DB row is written. */
    @Transactional
    public Template create(String wabaId, String name, String category, String language,
                           String bodyText,
                           List<String> variableExamples,
                           String headerFormat,
                           String headerText,
                           String headerHandle,
                           String footerText,
                           List<java.util.Map<String, Object>> buttons,
                           String urlButtonExample,
                           List<java.util.Map<String, Object>> cards,
                           Boolean addSecurityRecommendation,
                           Integer codeExpirationMinutes,
                           String otpButtonText) {
        Customer customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));

        templateRepository.findByWabaIdAndNameAndLanguageCode(wabaId, name, language).ifPresent(t -> {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Template " + name + " (" + language + ") already exists. Delete it first to recreate.");
        });

        String accessToken = accessTokenFor(customer);

        // For Authentication, Meta dictates the body. Persist a canonical placeholder so
        // the inbox preview / list can still show something readable.
        boolean isAuth = "AUTHENTICATION".equalsIgnoreCase(category);
        String resolvedBody = isAuth ? "*{{1}}* is your verification code." : bodyText;

        MetaApiClient.CreateTemplatePayload payload = new MetaApiClient.CreateTemplatePayload(
                name, category, language, resolvedBody, variableExamples,
                emptyToNull(headerFormat), headerText, emptyToNull(headerHandle),
                footerText, buttons, urlButtonExample,
                cards,
                addSecurityRecommendation, codeExpirationMinutes, emptyToNull(otpButtonText));
        MetaApiClient.TemplateCreateResult result = metaApiClient.createTemplate(wabaId, payload, accessToken);

        Template t = Template.builder()
                .customer(customer)
                .wabaId(wabaId)
                .name(name)
                .languageCode(language)
                .category(category)
                .bodyText(resolvedBody)
                .addSecurityRecommendation(isAuth ? Boolean.TRUE.equals(addSecurityRecommendation) : null)
                .codeExpirationMinutes(isAuth ? codeExpirationMinutes : null)
                .otpButtonText(isAuth ? emptyToNull(otpButtonText) : null)
                .headerText(emptyToNull(headerText))
                .headerFormat(emptyToNull(headerFormat))
                .footerText(emptyToNull(footerText))
                .buttons(buttons == null || buttons.isEmpty() ? null : buttons)
                .cards(cards == null || cards.isEmpty() ? null : cards)
                .variableExamples(variableExamples == null || variableExamples.isEmpty() ? null : variableExamples)
                .metaTemplateId(result.id())
                .metaStatus(result.status())
                .build();
        templateRepository.save(t);
        log.info("[TEMPLATE] created id={} name={} lang={} status={}", t.getId(), name, language, result.status());
        return t;
    }

    private static String emptyToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    @Transactional
    public void delete(UUID id) {
        Template t = templateRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found"));
        String accessToken = accessTokenFor(t.getCustomer());
        try {
            metaApiClient.deleteTemplate(t.getWabaId(), t.getName(), accessToken);
        } catch (Exception e) {
            // If Meta says it's already gone, treat that as a successful delete from our side.
            log.warn("[TEMPLATE] Meta delete failed for {}, removing local row anyway: {}", t.getName(), e.getMessage());
        }
        templateRepository.delete(t);
        log.info("[TEMPLATE] deleted id={} name={}", id, t.getName());
    }

    /** Pull the latest status for every template from Meta and update local rows. Add new ones we haven't seen. */
    @Transactional
    public int refresh(String wabaId) {
        Customer customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));
        String accessToken = accessTokenFor(customer);

        List<MetaApiClient.TemplateInfo> remote = metaApiClient.listTemplates(wabaId, accessToken);
        int updated = 0;
        for (MetaApiClient.TemplateInfo info : remote) {
            if (info.name() == null || info.language() == null) continue;
            Template existing = templateRepository
                    .findByWabaIdAndNameAndLanguageCode(wabaId, info.name(), info.language())
                    .orElse(null);
            if (existing != null) {
                existing.setMetaTemplateId(info.id());
                existing.setMetaStatus(info.status());
                existing.setMetaRejectionReason(info.reason());
                if (info.category() != null) existing.setCategory(info.category());
                templateRepository.save(existing);
                updated++;
            }
            // Note: we don't auto-import templates created outside our UI — body_text isn't returned by the
            // list endpoint, so we'd be adopting an empty row. Surface as a "discovered, not imported" later.
        }
        log.info("[TEMPLATE] refresh wabaId={} reconciled {} of {} remote rows", wabaId, updated, remote.size());
        return updated;
    }

    /**
     * Apply a single message_template_status_update webhook payload onto the matching local row.
     * Idempotent — same event delivered twice yields the same end state.
     */
    @Transactional
    public boolean applyStatusUpdate(String wabaId, String name, String language,
                                      String event, String metaTemplateId, String reason) {
        if (name == null || language == null) return false;
        Template t = templateRepository
                .findByWabaIdAndNameAndLanguageCode(wabaId, name, language)
                .orElse(null);
        if (t == null) {
            log.info("[TEMPLATE] status update for unknown template wabaId={} name={} lang={} — ignored", wabaId, name, language);
            return false;
        }
        // Map Meta's `event` (APPROVED/REJECTED/FLAGGED/PAUSED/...) to our metaStatus field as-is.
        if (event != null && !event.isBlank()) t.setMetaStatus(event);
        if (metaTemplateId != null && !metaTemplateId.isBlank()) t.setMetaTemplateId(metaTemplateId);
        // Only stash the reason on REJECTED; otherwise clear stale rejection text.
        if ("REJECTED".equalsIgnoreCase(event)) {
            t.setMetaRejectionReason(reason);
        } else if ("APPROVED".equalsIgnoreCase(event)) {
            t.setMetaRejectionReason(null);
        }
        templateRepository.save(t);
        log.info("[TEMPLATE] status update applied wabaId={} name={} lang={} → {}", wabaId, name, language, event);
        return true;
    }

    private String accessTokenFor(Customer customer) {
        return businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(customer)
                .map(t -> t.getAccessToken())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.PRECONDITION_FAILED,
                        "No access token for wabaId=" + customer.getWabaId()));
    }
}
