package com.smartx.metaprovider.template;

import com.smartx.metaprovider.domain.Template;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/templates")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER')")
public class TemplateController {

    private final TemplateService templateService;
    private final WabaAuthorizationService authz;
    private final com.smartx.metaprovider.repository.CustomerRepository customerRepository;
    private final com.smartx.metaprovider.repository.BusinessTokenRepository businessTokenRepository;
    private final com.smartx.metaprovider.meta.MetaApiClient metaApiClient;

    @GetMapping
    public List<TemplateDto> list(@RequestParam String wabaId) {
        authz.assertAccess(wabaId);
        return templateService.list(wabaId).stream().map(TemplateDto::from).toList();
    }

    @PostMapping
    public ResponseEntity<TemplateDto> create(@RequestBody CreateRequest req) {
        authz.assertAccess(req.wabaId());
        Template t = templateService.create(
                req.wabaId(), req.name(), req.category(), req.language(), req.bodyText(),
                req.variableExamples(),
                req.headerFormat(), req.headerText(), req.headerHandle(),
                req.footerText(),
                req.buttons(), req.urlButtonExample(),
                req.cards(),
                req.addSecurityRecommendation(), req.codeExpirationMinutes(), req.otpButtonText());
        return ResponseEntity.status(HttpStatus.CREATED).body(TemplateDto.from(t));
    }

    /**
     * Upload a sample image/video/document for a media-header template. The browser
     * sends the file as multipart; we forward to Meta's resumable /uploads endpoint
     * and return the resulting `header_handle` to the caller. The handle is short-lived
     * — use it on the create-template POST that follows.
     */
    @PostMapping(value = "/upload-header-media",
                 consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<java.util.Map<String, Object>> uploadHeaderMedia(
            @org.springframework.web.bind.annotation.RequestParam("wabaId") String wabaId,
            @org.springframework.web.bind.annotation.RequestParam("file")
                    org.springframework.web.multipart.MultipartFile file) throws java.io.IOException {
        authz.assertAccess(wabaId);
        var customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Unknown wabaId: " + wabaId));
        var token = businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(customer)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        HttpStatus.PRECONDITION_FAILED, "No access token for wabaId=" + wabaId));

        String handle = metaApiClient.uploadResumableHandle(
                file.getBytes(), file.getContentType(), token.getAccessToken());
        return ResponseEntity.ok(java.util.Map.of(
                "handle", handle,
                "mimeType", file.getContentType() == null ? "" : file.getContentType(),
                "filename", file.getOriginalFilename() == null ? "" : file.getOriginalFilename()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        // Authz happens inside the service via the row's wabaId — keep controller thin.
        templateService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refresh")
    public Map<String, Object> refresh(@RequestParam String wabaId) {
        authz.assertAccess(wabaId);
        int n = templateService.refresh(wabaId);
        return Map.of("reconciled", n);
    }

    public record CreateRequest(
            @NotBlank String wabaId,
            @NotBlank String name,
            @NotBlank String category,
            @NotBlank String language,
            String bodyText,                              // not @NotBlank — Authentication doesn't supply one
            java.util.List<String> variableExamples,
            String headerFormat,
            String headerText,
            String headerHandle,
            String footerText,
            java.util.List<java.util.Map<String, Object>> buttons,
            String urlButtonExample,
            java.util.List<java.util.Map<String, Object>> cards,
            // Authentication-only
            Boolean addSecurityRecommendation,
            Integer codeExpirationMinutes,
            String otpButtonText
    ) {}

    public record TemplateDto(
            UUID id, String wabaId, String name, String languageCode, String category,
            String bodyText, String headerText, String headerFormat, String footerText,
            java.util.List<java.util.Map<String, Object>> buttons,
            java.util.List<java.util.Map<String, Object>> cards,
            java.util.List<String> variableExamples,
            Boolean addSecurityRecommendation,
            Integer codeExpirationMinutes,
            String otpButtonText,
            String metaTemplateId, String metaStatus, String metaRejectionReason,
            Instant createdAt
    ) {
        static TemplateDto from(Template t) {
            return new TemplateDto(t.getId(), t.getWabaId(), t.getName(), t.getLanguageCode(),
                    t.getCategory(), t.getBodyText(), t.getHeaderText(), t.getHeaderFormat(), t.getFooterText(),
                    t.getButtons(), t.getCards(), t.getVariableExamples(),
                    t.getAddSecurityRecommendation(), t.getCodeExpirationMinutes(), t.getOtpButtonText(),
                    t.getMetaTemplateId(), t.getMetaStatus(),
                    t.getMetaRejectionReason(), t.getCreatedAt());
        }
    }
}
