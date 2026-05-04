package com.smartx.metaprovider.inbox;

import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.ConversationStatus;
import com.smartx.metaprovider.inbox.dto.ConversationSearchResultDto;
import com.smartx.metaprovider.inbox.dto.ConversationSummaryDto;
import com.smartx.metaprovider.inbox.dto.MessageDto;
import com.smartx.metaprovider.inbox.dto.SendMessageRequest;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/conversations")
@RequiredArgsConstructor
public class ConversationController {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AppUserRepository appUserRepository;
    private final WabaAuthorizationService wabaAuthorizationService;
    private final InboxActionService inboxActionService;

    /**
     * List conversations. Admins see all WABAs (or pass {@code ?wabaId=…} to filter).
     * Owners/agents see only their own WABA.
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<Page<ConversationSummaryDto>> list(
            @RequestParam(required = false) String wabaId,
            @RequestParam(required = false) ConversationStatus status,
            @RequestParam(required = false, defaultValue = "ALL") String assignedTo,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "50") int size) {

        String scopedWabaId = scopeWabaId(wabaId);

        String assigneeFilter = "ALL";
        UUID assigneeId = null;
        if ("me".equalsIgnoreCase(assignedTo)) {
            assigneeFilter = "ASSIGNED_TO";
            assigneeId = currentUserId();
        } else if ("unassigned".equalsIgnoreCase(assignedTo)) {
            assigneeFilter = "UNASSIGNED";
        } else if (looksLikeUuid(assignedTo)) {
            assigneeFilter = "ASSIGNED_TO";
            assigneeId = UUID.fromString(assignedTo);
        }

        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "lastMessageAt"));
        return ResponseEntity.ok(
                conversationRepository.search(scopedWabaId, status, assigneeFilter, assigneeId, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<ConversationSummaryDto> get(@PathVariable UUID id) {
        Conversation c = loadAndAuthorize(id);
        return ResponseEntity.ok(conversationRepository.findSummaryById(c.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Conversation summary missing: " + id)));
    }

    @GetMapping("/{id}/messages")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<Page<MessageDto>> messages(
            @PathVariable UUID id,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "50") int size) {
        loadAndAuthorize(id);
        Pageable pageable = PageRequest.of(page, size);
        Page<MessageDto> result = messageRepository.findByConversationIdOrderByCreatedAtAsc(id, pageable)
                .map(MessageDto::from);
        return ResponseEntity.ok(result);
    }

    @GetMapping("/search")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<Page<ConversationSearchResultDto>> search(
            @RequestParam String q,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "50") int size) {
        String scopedWabaId = scopeWabaId(null);
        int offset = page * size;
        List<Object[]> rows = messageRepository.searchMessages(scopedWabaId, q, size, offset);
        List<ConversationSearchResultDto> results = rows.stream()
                .map(r -> new ConversationSearchResultDto(
                        (UUID) r[0],
                        (UUID) r[1],
                        (String) r[2],
                        (String) r[3],
                        (String) r[4],
                        ((Timestamp) r[5]).toInstant()))
                .toList();
        // total is unknown without a second COUNT query; surface a windowed page for v1.
        long total = (long) (page * size + results.size() + (results.size() == size ? 1 : 0));
        return ResponseEntity.ok(new PageImpl<>(results, PageRequest.of(page, size), total));
    }

    @PostMapping("/{id}/messages")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<MessageDto> sendMessage(
            @PathVariable UUID id,
            @Valid @RequestBody SendMessageRequest request) {
        Conversation c = loadAndAuthorize(id);
        String email = currentEmail();
        com.smartx.metaprovider.domain.Message m = inboxActionService.sendText(c, email, request.getText());
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(MessageDto.from(m));
    }

    /** Outbound template message. Bypasses the 24h window since approved templates are exempt. */
    @PostMapping("/{id}/messages/template")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<MessageDto> sendTemplateMessage(
            @PathVariable UUID id,
            @RequestBody SendTemplateRequest request) {
        Conversation c = loadAndAuthorize(id);
        String email = currentEmail();
        com.smartx.metaprovider.domain.Message m = inboxActionService.sendTemplate(
                c, email, request.templateName(), request.languageCode(), request.variables());
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(MessageDto.from(m));
    }

    public record SendTemplateRequest(
            String templateName,
            String languageCode,
            java.util.List<String> variables) {}

    /** Outbound media reply. Multipart: file (required) + caption (optional). */
    @PostMapping(value = "/{id}/messages/media",
                 consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<MessageDto> sendMediaMessage(
            @PathVariable UUID id,
            @org.springframework.web.bind.annotation.RequestParam("file")
                    org.springframework.web.multipart.MultipartFile file,
            @org.springframework.web.bind.annotation.RequestParam(value = "caption", required = false)
                    String caption) throws java.io.IOException {
        Conversation c = loadAndAuthorize(id);
        String email = currentEmail();
        com.smartx.metaprovider.domain.Message m = inboxActionService.sendMedia(
                c, email, file.getBytes(), file.getContentType(), file.getOriginalFilename(), caption);
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(MessageDto.from(m));
    }

    @PostMapping("/{id}/claim")
    @PreAuthorize("hasAnyRole('WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<ConversationSummaryDto> claim(@PathVariable UUID id) {
        Conversation c = loadAndAuthorize(id);
        inboxActionService.claim(c, currentEmail());
        return ResponseEntity.ok(conversationRepository.findSummaryById(c.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Conversation summary missing: " + id)));
    }

    @PostMapping("/{id}/take-over")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<ConversationSummaryDto> takeOver(@PathVariable UUID id) {
        Conversation c = loadAndAuthorize(id);
        inboxActionService.takeOver(c, currentEmail());
        return ResponseEntity.ok(conversationRepository.findSummaryById(c.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Conversation summary missing: " + id)));
    }

    @PostMapping("/{id}/release")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<ConversationSummaryDto> release(@PathVariable UUID id) {
        Conversation c = loadAndAuthorize(id);
        inboxActionService.release(c);
        return ResponseEntity.ok(conversationRepository.findSummaryById(c.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Conversation summary missing: " + id)));
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private Conversation loadAndAuthorize(UUID id) {
        Conversation c = conversationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Conversation not found: " + id));
        wabaAuthorizationService.assertAccess(c.getWabaId());
        return c;
    }

    /**
     * Returns the WABA id this caller is allowed to query, or null for admins (no filter).
     * If a non-admin passes a {@code ?wabaId=…} param, it must match their own WABA.
     */
    private String scopeWabaId(String requested) {
        if (wabaAuthorizationService.isAdmin()) {
            return requested; // null = all WABAs
        }
        String mine = wabaAuthorizationService.getCurrentWabaId();
        if (requested != null && !requested.equals(mine)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Access denied for wabaId " + requested);
        }
        return mine;
    }

    private UUID currentUserId() {
        return appUserRepository.findByEmail(currentEmail()).map(u -> u.getId()).orElse(null);
    }

    private static String currentEmail() {
        return org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication().getName();
    }

    private static boolean looksLikeUuid(String s) {
        if (s == null) return false;
        try { UUID.fromString(s); return true; } catch (Exception e) { return false; }
    }
}
